type YesNo = 'yes' | 'no';

/** Never put names, emails, titles or ids in params; only a few fixed, low-cardinality values. */
export interface AnalyticsEvents {
  project_created: Record<string, never>;
  wall_added: Record<string, never>;
  obstruction_added: { obstruction_kind: 'door' | 'window' | 'outlet' | 'generic' };
  poster_added: { poster_shape: 'rect' | 'circle' | 'diamond'; has_image: YesNo };
  poster_image_set: Record<string, never>;
  poster_placed: Record<string, never>;
  dimensions_printed: { length_mode: 'inches' | 'feet-inches'; color: YesNo; dimensions: YesNo };
  project_visibility_changed: { visibility: 'private' | 'public' };
  project_edit_started: Record<string, never>;
  project_edit_finished: { outcome: 'saved' | 'cancelled' | 'left' | 'new_project' };
  wall_photo_added: { replaced: YesNo };
  wall_photo_removed: Record<string, never>;
  project_exported: { storage: 'device' | 'account' };
  project_imported: { storage: 'device' | 'account' };
  device_projects_moved: { outcome: 'all' | 'some' | 'none' };
}
