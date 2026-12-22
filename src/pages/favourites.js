import { createLibraryPage } from './library.js';
export const mountFavourites = createLibraryPage({ key: 'favourites', title: 'Favourites', subtitle: 'Components you marked with a heart.', filter: 'favourites', emptyTitle: 'No favourites yet', emptyText: 'Tap the heart on any component to keep it close.' });
