// This property schema is embedded in request schemas. Invalid names reach intake
// so they can be skipped without failing validation of the entire batch.
export const applicationNameSchema = {
    description:
        'Application names must contain 1–255 Unicode code points and cannot be blank or contain NUL or unpaired UTF-16 surrogates. Punctuation is allowed. Bulk telemetry skips items with invalid application names.',
    type: 'string',
    example: 'checkout-service',
} as const;
