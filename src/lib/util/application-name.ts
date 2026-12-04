export function isValidApplicationName(name: string): boolean {
    return (
        name.length <= 510 &&
        Array.from(name).length <= 255 &&
        name.trim().length > 0 &&
        !/[\0\p{Cs}]/u.test(name)
    );
}
