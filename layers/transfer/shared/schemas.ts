import { z } from 'zod'
import type { Role } from '../../core/shared/policy'

/** A person of the organization a subject access can be created for. */
export interface SubjectOptionDto {
  id: string
  name: string
  email: string
  role: Role
  status: 'active' | 'deactivated'
}

/** What a subject access or team package contains, before downloading. */
export interface PackageSummaryDto {
  about: { id: string; name: string }
  tables: Array<{ id: string; title: string; count: number }>
}

/** A team the caller may download the package of. */
export interface ExportableTeamDto {
  id: string
  name: string
  status: 'active' | 'paused' | 'archived'
}

/** Formats of a list export (J1). */
export const LIST_EXPORT_FORMATS = ['xlsx', 'csv', 'json'] as const
export type ListExportFormat = (typeof LIST_EXPORT_FORMATS)[number]
export const listExportFormatSchema = z.enum(LIST_EXPORT_FORMATS).default('xlsx')
/** At most this many rows per list export; longer lists need narrower filters. */
export const LIST_EXPORT_LIMIT = 10_000
