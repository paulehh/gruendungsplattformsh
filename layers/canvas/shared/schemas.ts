import { z } from 'zod'
import type { CanvasContent } from './content'
import type { CanvasKind, FieldKey } from './fields'
import {
  BUSINESS_MODEL_FIELDS,
  MAX_COMMENT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_VERSION_NAME_LENGTH,
} from './fields'

/** Zod schemas and DTO types of the canvas module, shared by client and server. */

const field = z.enum(BUSINESS_MODEL_FIELDS)
const noteText = z.string().trim().min(1).max(MAX_NOTE_LENGTH)
const position = z.number().int().min(0).max(10_000)

/** One change of the canvas. Note ids are created by the client (UUID). */
export const operationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('add'),
    id: z.uuid(),
    field,
    text: noteText,
    /** Position inside the field; omitted: at the end. */
    index: position.optional(),
  }),
  z.object({ type: z.literal('update'), id: z.uuid(), text: noteText }),
  z.object({ type: z.literal('move'), id: z.uuid(), field, index: position }),
  z.object({ type: z.literal('remove'), id: z.uuid() }),
])
export type CanvasOperation = z.output<typeof operationSchema>

export const operationsSchema = z.object({
  operations: z.array(operationSchema).min(1).max(50),
})

export const versionCreateSchema = z.object({
  name: z.string().trim().min(1).max(MAX_VERSION_NAME_LENGTH),
})

export const commentCreateSchema = z.object({
  field,
  body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH),
})

export const commentUpdateSchema = z.object({
  resolved: z.boolean(),
})

// --- DTOs --------------------------------------------------------------------

export interface CanvasBoardDto {
  id: string
  teamId: string
  kind: CanvasKind
  content: CanvasContent
  /** Yjs state (base64) – the browser builds its live document from it. */
  state: string
  noteCount: number
  /** Increases with every saved change. */
  revision: number
  updatedAt: string
  updatedByName: string | null
}

export interface CanvasTeamDto {
  team: { id: string; name: string }
  board: CanvasBoardDto | null
}

/** One row of the overview for the advisory team. */
export interface CanvasOverviewRowDto {
  teamId: string
  teamName: string
  phaseName: string | null
  boardId: string | null
  noteCount: number
  filledFields: number
  updatedAt: string | null
  openComments: number
}

export type CanvasVersionSource = 'manual' | 'before_restore'

export interface CanvasVersionDto {
  id: string
  boardId: string
  name: string
  source: CanvasVersionSource
  noteCount: number
  createdAt: string
  createdByName: string | null
}

export interface CanvasVersionDetailDto extends CanvasVersionDto {
  content: CanvasContent
}

export interface CanvasCommentDto {
  id: string
  boardId: string
  field: FieldKey
  body: string
  authorId: string | null
  authorName: string | null
  createdAt: string
  resolvedAt: string | null
  resolvedByName: string | null
}
