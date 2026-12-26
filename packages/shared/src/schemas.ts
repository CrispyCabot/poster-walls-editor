import { z } from 'zod';
import { IdSchema } from './ids.js';

const PositiveInches = z.number().positive().finite();
const NonNegativeInches = z.number().nonnegative().finite();
export const MAX_OBSTRUCTIONS_PER_WALL = 50;
export const MAX_PLACEMENTS_PER_WALL = 500;

const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a #rrggbb hex color');

export const ObstructionKindSchema = z.enum(['door', 'window', 'outlet', 'generic']);
export type ObstructionKind = z.infer<typeof ObstructionKindSchema>;

export const ObstructionSchema = z.object({
  id: IdSchema,
  kind: ObstructionKindSchema,
  label: z.string().max(80),
  /** Bottom-left corner in wall space. */
  xIn: z.number().finite(),
  yIn: z.number().finite(),
  widthIn: PositiveInches,
  heightIn: PositiveInches,
});
export type Obstruction = z.infer<typeof ObstructionSchema>;

export const WallSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(120),
  widthIn: PositiveInches,
  heightIn: PositiveInches,
  obstructions: z.array(ObstructionSchema).max(MAX_OBSTRUCTIONS_PER_WALL).default([]),
  /** Paint colour, so the wall reads the way the room does. */
  backgroundColor: HexColor.default('#FFFFFF'),
});
/** Parsed form: `obstructions` is always present. */
export type Wall = z.infer<typeof WallSchema>;
/** Construction form: `obstructions` may be omitted. Use for request bodies. */
export type WallInput = z.input<typeof WallSchema>;

/** A photo of the wall as it was really hung, one per wall. */
export const WallPhotoSchema = z.object({
  imageKey: z.string().max(300),
  uploadedAt: z.string(),
});
export type WallPhoto = z.infer<typeof WallPhotoSchema>;

export const PosterSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(200),
  widthIn: PositiveInches,
  heightIn: PositiveInches,
  frameWidthIn: NonNegativeInches.default(1),
  frameColor: HexColor.default('#000000'),
  /**
   * How the poster hangs. Width and height are always the bounding box —
   * a circle's diameter, or the box a diamond's points touch.
   */
  shape: z.enum(['rect', 'circle', 'diamond']).default('rect'),
  imageKey: z.string().max(300).optional(),
});
/** Parsed form: defaulted fields are present. */
export type Poster = z.infer<typeof PosterSchema>;
/** Construction form: defaulted fields may be omitted. Use for request bodies. */
export type PosterInput = z.input<typeof PosterSchema>;

export const PlacementSchema = z.object({
  posterId: IdSchema,
  /** Center of the framed poster, in wall space. */
  centerXIn: z.number().finite(),
  centerYIn: z.number().finite(),
});
export type Placement = z.infer<typeof PlacementSchema>;

export const VisibilitySchema = z.enum(['private', 'public']);
export type Visibility = z.infer<typeof VisibilitySchema>;

export const ProjectSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(200),
  visibility: VisibilitySchema,
  version: z.number().int().nonnegative(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const CreateProjectSchema = z.object({
  name: z.string().min(1).max(200),
  visibility: VisibilitySchema.default('private'),
});
/** Parsed form: `visibility` is always present. */
export type CreateProject = z.infer<typeof CreateProjectSchema>;
/**
 * Request-body form: `visibility` may be omitted. `z.infer` resolves to zod's
 * OUTPUT type, where a `.default()` field is required — so typing a request
 * body as `CreateProject` would reject `{ name: 'x' }`, the very omission the
 * default exists to serve.
 */
export type CreateProjectInput = z.input<typeof CreateProjectSchema>;

export const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(200),
  visibility: VisibilitySchema,
  /** The version the client last read. A mismatch means someone else wrote. */
  version: z.number().int().nonnegative(),
});
export type UpdateProject = z.infer<typeof UpdateProjectSchema>;

/** Wall as submitted by a client; the server assigns the id. */
export const CreateWallSchema = WallSchema.omit({ id: true });
export type CreateWall = z.infer<typeof CreateWallSchema>;
/** `obstructions` carries a .default([]), so construction needs the input type. */
export type CreateWallInput = z.input<typeof CreateWallSchema>;

/** Poster as submitted by a client; the server assigns the id. */
export const CreatePosterSchema = PosterSchema.omit({ id: true });
export type CreatePoster = z.infer<typeof CreatePosterSchema>;
/** frameWidthIn and frameColor default, so construction needs the input type. */
export type CreatePosterInput = z.input<typeof CreatePosterSchema>;

/** The full set of placements for one wall, replaced as a unit. */
export const PlacementsSchema = z.object({
  placements: z.array(PlacementSchema).max(MAX_PLACEMENTS_PER_WALL),
});
export type Placements = z.infer<typeof PlacementsSchema>;

/** Everything needed to draw a small preview of a project. */
export const ProjectPreviewSchema = z.object({
  id: IdSchema,
  name: z.string(),
  visibility: VisibilitySchema,
  updatedAt: z.string(),
  wall: WallSchema.nullable(),
  posters: z.array(PosterSchema),
  placements: z.array(PlacementSchema),
});
export type ProjectPreview = z.infer<typeof ProjectPreviewSchema>;

/**
 * A whole project sent as one body, to become a new project. Ids are only
 * references between walls, posters and placements; the server assigns new ones.
 */
export const CopyProjectSchema = z.object({
  name: z.string().min(1).max(200),
  visibility: VisibilitySchema.default('private'),
  walls: z.array(WallSchema).max(100),
  posters: z.array(PosterSchema).max(1000),
  placementsByWall: z.record(IdSchema, z.array(PlacementSchema).max(MAX_PLACEMENTS_PER_WALL)),
});
export type CopyProject = z.infer<typeof CopyProjectSchema>;
export type CopyProjectInput = z.input<typeof CopyProjectSchema>;
