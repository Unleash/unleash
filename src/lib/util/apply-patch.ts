import fastJsonPatch, { type Operation } from 'fast-json-patch';
import BadDataError from '../error/bad-data-error.js';

export const applyPatch = <T>(document: T, operations: Operation[]) => {
    try {
        const { newDocument } = fastJsonPatch.applyPatch(
            document,
            operations,
            false,
            false,
        );
        return { newDocument };
    } catch (error) {
        throw new BadDataError(error.message);
    }
};
