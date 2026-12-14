export const surfaceFor = (component) => (component?.endsWith('/Print') ? 'document' : 'app');

export const applySurface = (component) => {
    document.documentElement.dataset.surface = surfaceFor(component);
};
