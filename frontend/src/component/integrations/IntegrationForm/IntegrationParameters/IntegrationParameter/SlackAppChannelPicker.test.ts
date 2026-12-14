import { describe, expect, it } from 'vitest';
import {
    normalizeChannels,
    toChannels,
    toDefaultChannels,
    toSelectedChannels,
} from './SlackAppChannelPicker';

describe('reading the stored default channels', () => {
    it('splits the comma-separated value and trims each channel', () => {
        expect(toSelectedChannels('general, feature-flags ,ops')).toEqual([
            'general',
            'feature-flags',
            'ops',
        ]);
    });

    it('drops empty and duplicate channels', () => {
        expect(toSelectedChannels('general,, general, ')).toEqual(['general']);
    });

    it('treats a missing value as no channels', () => {
        expect(toSelectedChannels(undefined)).toEqual([]);
    });
});

describe('writing the default channels', () => {
    it('joins the channels with commas', () => {
        expect(toDefaultChannels(['general', 'ops'])).toBe('general, ops');
    });

    it('splits pasted comma-separated entries', () => {
        expect(normalizeChannels(['general,ops', 'general'])).toEqual([
            'general',
            'ops',
        ]);
    });
});

describe('reading the available channels', () => {
    it('sorts the channels and drops anything that is not a name', () => {
        expect(toChannels(['ops', 42, 'general', 'ops'])).toEqual([
            'general',
            'ops',
        ]);
    });

    it('treats a missing value as no channels', () => {
        expect(toChannels(undefined)).toEqual([]);
    });
});
