import React from 'react';

/**
 * Staff-only editors, loaded on demand so visitors never download them.
 * Render them only when `isAdmin`, inside <React.Suspense fallback={null}>.
 */
export const MemberFormModal = React.lazy(() =>
  import('./AdminModals').then((m) => ({ default: m.MemberFormModal }))
);
export const ProjectFormModal = React.lazy(() =>
  import('./AdminModals').then((m) => ({ default: m.ProjectFormModal }))
);
export const GalleryFormModal = React.lazy(() =>
  import('./AdminModals').then((m) => ({ default: m.GalleryFormModal }))
);
export const VideoFormModal = React.lazy(() =>
  import('./AdminModals').then((m) => ({ default: m.VideoFormModal }))
);
export const SchematicFormModal = React.lazy(() =>
  import('./AdminModals').then((m) => ({ default: m.SchematicFormModal }))
);
export const TimelineEventFormModal = React.lazy(() =>
  import('./AdminModals').then((m) => ({ default: m.TimelineEventFormModal }))
);
