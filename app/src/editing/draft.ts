import type { CreatePosterInput, CreateWallInput, Placement, Poster, Wall } from '@pwe/shared';
import type { DraftApi } from './DraftApi.js';
import type { ProjectDraft } from './ProjectDraft.js';
import type { SaveResult } from './SaveResult.js';

const DRAFT_PREFIX = 'draft-';

export const newDraftId = () => `${DRAFT_PREFIX}${crypto.randomUUID()}`;

const byId = <T extends { id: string }>(items: T[], id: string) => items.find((i) => i.id === id);

function wallInput({ id: _id, ...wall }: Wall): CreateWallInput {
  return wall;
}

function posterInput({ id: _id, ...poster }: Poster): CreatePosterInput {
  return poster;
}

function sameWall(a: Wall, b: Wall): boolean {
  return (
    a.name === b.name &&
    a.widthIn === b.widthIn &&
    a.heightIn === b.heightIn &&
    a.backgroundColor === b.backgroundColor &&
    JSON.stringify(a.obstructions) === JSON.stringify(b.obstructions)
  );
}

function samePoster(a: Poster, b: Poster): boolean {
  return (
    a.name === b.name &&
    a.widthIn === b.widthIn &&
    a.heightIn === b.heightIn &&
    a.frameWidthIn === b.frameWidthIn &&
    a.frameColor === b.frameColor &&
    a.shape === b.shape &&
    a.imageKey === b.imageKey
  );
}

function samePlacements(a: Placement[], b: Placement[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (p, i) =>
        p.posterId === b[i]!.posterId && p.centerXIn === b[i]!.centerXIn && p.centerYIn === b[i]!.centerYIn,
    )
  );
}

export const draftImageKeys = (draft: ProjectDraft): string[] =>
  draft.posters.flatMap((p) => (p.imageKey === undefined ? [] : [p.imageKey]));

export function isDirty(base: ProjectDraft, draft: ProjectDraft): boolean {
  if (base.name !== draft.name || base.visibility !== draft.visibility) return true;
  if (base.walls.length !== draft.walls.length || base.posters.length !== draft.posters.length) return true;
  return (
    draft.walls.some((w) => {
      const before = byId(base.walls, w.id);
      return (
        before === undefined ||
        !sameWall(before, w) ||
        !samePlacements(base.placementsByWall[w.id] ?? [], draft.placementsByWall[w.id] ?? [])
      );
    }) ||
    draft.posters.some((p) => {
      const before = byId(base.posters, p.id);
      return before === undefined || !samePoster(before, p);
    })
  );
}

function renameWall(draft: ProjectDraft, from: string, to: string): ProjectDraft {
  const { [from]: placements = [], ...rest } = draft.placementsByWall;
  return {
    ...draft,
    walls: draft.walls.map((w) => (w.id === from ? { ...w, id: to } : w)),
    placementsByWall: { ...rest, [to]: placements },
  };
}

function renamePoster(draft: ProjectDraft, from: string, to: string): ProjectDraft {
  return {
    ...draft,
    posters: draft.posters.map((p) => (p.id === from ? { ...p, id: to } : p)),
    placementsByWall: Object.fromEntries(
      Object.entries(draft.placementsByWall).map(([wallId, placements]) => [
        wallId,
        placements.map((p) => (p.posterId === from ? { ...p, posterId: to } : p)),
      ]),
    ),
  };
}

/**
 * Writes the differences between `base` (what the server holds) and `draft`.
 * Each step updates the returned state as it succeeds, so after a failure a
 * second call with the returned `saved` and `draft` only does what is left.
 */
export async function saveDraft(base: ProjectDraft, draft: ProjectDraft, api: DraftApi): Promise<SaveResult> {
  let saved = base;
  let target = draft;
  try {
    if (saved.name !== target.name || saved.visibility !== target.visibility) {
      const version = await api.updateProject({ name: target.name, visibility: target.visibility, version: saved.version });
      saved = { ...saved, name: target.name, visibility: target.visibility, version };
      target = { ...target, version };
    }

    for (const wall of saved.walls.filter((w) => byId(target.walls, w.id) === undefined)) {
      await api.removeWall(wall.id);
      const { [wall.id]: _gone, ...placementsByWall } = saved.placementsByWall;
      saved = { ...saved, walls: saved.walls.filter((w) => w.id !== wall.id), placementsByWall };
    }
    for (const wall of target.walls.filter((w) => byId(saved.walls, w.id) === undefined)) {
      const created = await api.addWall(wallInput(wall));
      target = renameWall(target, wall.id, created.id);
      saved = {
        ...saved,
        walls: [...saved.walls, { ...wall, id: created.id }],
        placementsByWall: { ...saved.placementsByWall, [created.id]: [] },
      };
    }
    for (const wall of target.walls) {
      if (sameWall(byId(saved.walls, wall.id)!, wall)) continue;
      await api.updateWall(wall.id, wallInput(wall));
      saved = { ...saved, walls: saved.walls.map((w) => (w.id === wall.id ? wall : w)) };
    }

    // A removed poster's image is deleted with it unless another poster still
    // uses it, so removals whose image moves to another poster wait until last.
    const keptImages = new Set(target.posters.flatMap((p) => (p.imageKey === undefined ? [] : [p.imageKey])));
    const removed = saved.posters.filter((p) => byId(target.posters, p.id) === undefined);
    const late = removed.filter((p) => p.imageKey !== undefined && keptImages.has(p.imageKey));
    const removePoster = async (poster: Poster) => {
      await api.removePoster(poster.id);
      saved = { ...saved, posters: saved.posters.filter((p) => p.id !== poster.id) };
    };
    for (const poster of removed.filter((p) => !late.includes(p))) await removePoster(poster);

    for (const poster of target.posters.filter((p) => byId(saved.posters, p.id) === undefined)) {
      const created = await api.addPoster(posterInput(poster));
      target = renamePoster(target, poster.id, created.id);
      saved = { ...saved, posters: [...saved.posters, { ...poster, id: created.id }] };
    }
    for (const poster of target.posters) {
      if (samePoster(byId(saved.posters, poster.id)!, poster)) continue;
      await api.updatePoster(poster.id, posterInput(poster));
      saved = { ...saved, posters: saved.posters.map((p) => (p.id === poster.id ? poster : p)) };
    }

    for (const wall of target.walls) {
      const placements = target.placementsByWall[wall.id] ?? [];
      if (samePlacements(saved.placementsByWall[wall.id] ?? [], placements)) continue;
      await api.putPlacements(wall.id, placements);
      saved = { ...saved, placementsByWall: { ...saved.placementsByWall, [wall.id]: placements } };
    }

    for (const poster of late) await removePoster(poster);
    return { saved, draft: target };
  } catch (error) {
    return { saved, draft: target, error };
  }
}
