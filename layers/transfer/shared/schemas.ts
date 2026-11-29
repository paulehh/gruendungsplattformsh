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
