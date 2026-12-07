import fastJsonPatch, { type Operation } from 'fast-json-patch';
import BadDataError from '../error/bad-data-error.js';

const { applyOperation, deepClone, unescapePathComponent } = fastJsonPatch;

const keysOf = (pointer: string) =>
    pointer.split('/').slice(1).map(unescapePathComponent);

const staysInOwnData = (document: unknown, keys: string[]) => {
    let current: any = document;
    for (const key of keys) {
        if (
            typeof current !== 'object' ||
            current === null ||
            !Object.hasOwn(current, key)
        ) {
            return false;
        }
        current = current[key];
    }
    return true;
};

const rejectPointer = (pointer: string) => {
    throw new BadDataError(`Patch pointer "${pointer}" is not allowed`);
};

const assertPointersAllowed = (document: unknown, operation: Operation) => {
    if (!staysInOwnData(document, keysOf(operation.path).slice(0, -1))) {
        rejectPointer(operation.path);
    }
    if (
        'from' in operation &&
        !staysInOwnData(document, keysOf(operation.from))
    ) {
        rejectPointer(operation.from);
    }
};

export const applyPatch = <T>(document: T, operations: Operation[]) => {
    let newDocument: T = deepClone(document);
    for (const operation of operations) {
        assertPointersAllowed(newDocument, operation);
        try {
            newDocument = applyOperation(
                newDocument,
                operation,
                false,
                true,
            ).newDocument;
        } catch (error) {
            throw new BadDataError(error.message);
        }
    }
    return { newDocument };
};
