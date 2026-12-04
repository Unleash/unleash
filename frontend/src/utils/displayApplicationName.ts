export function displayApplicationName(name: string): string {
    const characters = Array.from(
        name.replace(/[<>\p{Cc}\p{Cf}\p{Cs}]/gu, '\uFFFD'),
    );
    return characters.length > 120
        ? `${characters.slice(0, 119).join('')}…`
        : characters.join('');
}
