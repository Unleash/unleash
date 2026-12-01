// shared between the back end and front end
export const compareVariantNames = (
    a: { name: string },
    b: { name: string },
) =>
    !a.name || !b.name
        ? Number(!a.name) - Number(!b.name)
        : a.name.localeCompare(b.name);
