import { createLibraryPage } from './library.js';
export const mountRecent = createLibraryPage({ key: 'recent', title: 'Recent components', subtitle: 'Added or changed in the last 14 days.', filter: 'recent', sort: 'updated', emptyTitle: 'Nothing recent', emptyText: 'Components you add or edit will show up here.' });
