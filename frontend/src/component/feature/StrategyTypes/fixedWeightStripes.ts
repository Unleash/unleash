import { alpha, decomposeColor } from '@mui/material';

export const stripes = ({
    stripeColor,
    gapColor,
    stripeWidthPx,
}: {
    stripeColor: string;
    gapColor: string;
    stripeWidthPx: number;
}) => {
    const stripePairWidthPx = stripeWidthPx * 2;
    return `repeating-linear-gradient(135deg, ${stripeColor} 0, ${stripeColor} ${stripeWidthPx}px, ${gapColor} ${stripeWidthPx}px, ${gapColor} ${stripePairWidthPx}px)`;
};

const dotStripeColor = (color: string) => {
    const [red, green, blue] = decomposeColor(color).values;
    const channels = [red, green, blue].map((channel) =>
        Math.round((channel * channel) / 255),
    );
    return `rgb(${channels.join(', ')})`;
};

export const fixedWeightDotStripes = (color: string) =>
    stripes({
        stripeColor: dotStripeColor(color),
        gapColor: alpha(color, 0.25),
        stripeWidthPx: 2,
    });
