import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { isObjectIdOrHexString, Types } from 'mongoose';
import {
  EVENTO_AUDITORIA_ACCESO,
  type NuevoRegistroAuditoria,
} from '../comun/auditoria';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import { cursosPermitidos, tieneAccesoACurso } from '../usuarios/alcance';
import { CargaDto, ConfirmarCargaDto } from './dto/carga.dto';
import { EstrategiaCarga } from './interfaces/estrategia-carga.interface';
import { ESTRATEGIAS_CARGA } from './estrategias/estrategias-carga.token';
import { type CargaConfirmada, EVENTO_CARGA_CONFIRMADA } from './eventos-carga';
import { tieneFirma } from './firmas-archivo';
import { ArchivoSubido } from './interfaces/archivo-subido.interface';
import { VistaPrevia } from './interfaces/vista-previa.interface';
import { FormatoInvalidoError } from './parsers/comun';
import { CargasRepository } from './repositorios/cargas.repository';
import { CargaDocument, FuenteCarga } from './schemas/carga.schema';

@Injectable()
export class CargasService {
  private readonly estrategias = new Map<FuenteCarga, EstrategiaCarga>();

  constructor(
    private readonly cargasRepo: CargasRepository,
    @Inject(ESTRATEGIAS_CARGA) estrategias: EstrategiaCarga[],
    private readonly eventos: EventEmitter2,
  ) {
    for (const estrategia of estrategias) {
      this.estrategias.set(estrategia.fuente, estrategia);
    }
  }

  previsualizar(
    archivo: ArchivoSubido,
    dto: CargaDto,
    usuario: UsuarioAutorizado,
  ): Promise<VistaPrevia> {
    const estrategia = this.estrategiaPara(dto, archivo, usuario);
    return this.ejecutarEstrategia(() =>
      estrategia.previsualizar(archivo, dto, usuario),
    );
  }

  async confirmar(
    archivo: ArchivoSubido,
    dto: ConfirmarCargaDto,
    usuario: UsuarioAutorizado,
    ip: string,
  ) {
    const estrategia = this.estrategiaPara(dto, archivo, usuario);
    const resoluciones = leerResoluciones(dto.resoluciones);
    const iniciadaEn = new Date();
    const cargaId = new Types.ObjectId();

    const resultado = await this.ejecutarEstrategia(() =>
      estrategia.procesarConfirmacion(
        archivo,
        dto,
        resoluciones,
        usuario,
        cargaId,
      ),
    );

    const carga = await this.cargasRepo.crear({
      _id: cargaId,
      fuente: dto.fuente,
      nombreArchivo: archivo.originalname.slice(0, 200),
      usuarioId: usuario.id,
      cursoId: resultado.cursoId,
      anio: resultado.anio,
      momento: resultado.momento,
      area: resultado.area,
      estado:
        resultado.errores.length === 0
          ? 'completada'
          : resultado.filasOk === 0
            ? 'fallida'
            : 'completadaConErrores',
      filasTotales: resultado.filasTotales,
      filasOk: resultado.filasOk,
      errores: resultado.errores,
      iniciadaEn,
      finalizadaEn: new Date(),
    });

    if (resultado.filasOk > 0) {
      const confirmada: CargaConfirmada = {
        cursoId: resultado.cursoId,
        anio: resultado.anio,
        fuente: dto.fuente,
      };
      // shortcut: recálculo dentro de la petición; pasar a un job de BullMQ
      // (sección 5.4) cuando las cargas sean asíncronas.
      await this.eventos.emitAsync(EVENTO_CARGA_CONFIRMADA, confirmada);
    }

    const registro: NuevoRegistroAuditoria = {
      usuarioId: usuario.id,
      accion: 'carga.crear',
      recurso: 'cargas',
      recursoId: String(cargaId),
      ip,
      fecha: new Date(),
    };
    this.eventos.emit(EVENTO_AUDITORIA_ACCESO, registro);

    return detalleCarga(carga);
  }

  // shortcut: últimas 50 cargas sin paginar ni filtrar; agregar filtros cuando haya muchas.
  async listar(usuario: UsuarioAutorizado) {
    const cargas = await this.cargasRepo.listarRecientes(
      this.fuentesPermitidas(usuario),
      cursosPermitidos(usuario),
    );
    return cargas.map(resumenCarga);
  }

  async obtener(id: Types.ObjectId, usuario: UsuarioAutorizado) {
    const carga = await this.cargasRepo.buscarPorId(id);
    if (!carga) throw new NotFoundException('La carga no existe');
    if (
      !this.fuentesPermitidas(usuario).includes(carga.fuente) ||
      !tieneAccesoACurso(usuario, carga.cursoId)
    ) {
      throw new ForbiddenException();
    }
    return detalleCarga(carga);
  }

  private async ejecutarEstrategia<T>(operacion: () => Promise<T>): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof FormatoInvalidoError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  /**
   * Estrategia de la fuente, después de revisar el permiso, la extensión y la
   * firma binaria (Magic Bytes). El permiso depende de la fuente, así que se
   * revisa aquí y no en el guard.
   */
  private estrategiaPara(
    dto: CargaDto,
    archivo: ArchivoSubido,
    usuario: UsuarioAutorizado,
  ): EstrategiaCarga {
    const estrategia = this.obtenerEstrategia(dto.fuente);
    if (!usuario.permisos.includes(estrategia.permiso)) {
      throw new ForbiddenException();
    }
    const nombre = archivo.originalname.toLowerCase();
    if (!nombre.endsWith(estrategia.extension)) {
      // El diagnóstico del DIA llega en .xls; exceljs solo lee .xlsx (sección 4.4).
      throw new BadRequestException(
        estrategia.extension === '.xlsx' && nombre.endsWith('.xls')
          ? 'El archivo es .xls (formato antiguo): ábralo en Excel y guárdelo como .xlsx'
          : `Solo se aceptan archivos ${estrategia.extension}`,
      );
    }
    if (!tieneFirma(archivo.buffer, estrategia.firmaBytes)) {
      throw new BadRequestException(
        `El archivo no tiene el formato ${estrategia.extension} esperado`,
      );
    }
    return estrategia;
  }

  /** Fuentes que el usuario puede cargar y consultar, según sus permisos. */
  private fuentesPermitidas(usuario: UsuarioAutorizado): string[] {
    return [...this.estrategias.values()]
      .filter(({ permiso }) => usuario.permisos.includes(permiso))
      .map(({ fuente }) => fuente);
  }

  private obtenerEstrategia(fuente: FuenteCarga): EstrategiaCarga {
    const estrategia = this.estrategias.get(fuente);
    if (!estrategia) {
      throw new BadRequestException(`Fuente de carga no soportada: ${fuente}`);
    }
    return estrategia;
  }
}

function leerResoluciones(json?: string): Record<string, string | null> {
  if (!json) return {};
  let valor: unknown;
  try {
    valor = JSON.parse(json);
  } catch {
    throw new BadRequestException('resoluciones no es un JSON válido');
  }
  const esValido =
    typeof valor === 'object' &&
    valor !== null &&
    !Array.isArray(valor) &&
    Object.entries(valor).every(
      ([fila, id]) =>
        /^\d+$/.test(fila) && (id === null || isObjectIdOrHexString(id)),
    );
  if (!esValido) {
    throw new BadRequestException(
      'resoluciones debe ser { "<fila>": "<alumnoId>" | null }',
    );
  }
  return valor as Record<string, string | null>;
}

function resumenCarga(carga: CargaDocument) {
  return {
    id: String(carga._id),
    fuente: carga.fuente,
    nombreArchivo: carga.nombreArchivo,
    cursoId: String(carga.cursoId),
    anio: carga.anio,
    momento: carga.momento,
    area: carga.area,
    estado: carga.estado,
    filasTotales: carga.filasTotales,
    filasOk: carga.filasOk,
    iniciadaEn: carga.iniciadaEn,
    finalizadaEn: carga.finalizadaEn,
  };
}

function detalleCarga(carga: CargaDocument) {
  return {
    ...resumenCarga(carga),
    errores: carga.errores.map(({ fila, campo, mensaje }) => ({
      fila,
      campo,
      mensaje,
    })),
  };
}
