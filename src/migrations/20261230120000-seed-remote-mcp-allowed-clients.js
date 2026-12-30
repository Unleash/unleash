// The default list before this migration.
const previousDefaultClients = {
    redirectUris: [
        'https://claude.ai/api/mcp/auth_callback',
        'https://claude.com/api/mcp/auth_callback',
        'https://chatgpt.com/connector_platform_oauth_redirect',
        'https://chatgpt.com/connector/oauth/*',
        'https://www.cursor.com/agents/mcp/oauth/callback',
        'https://vertexaisearch.cloud.google.com/oauth-redirect',
        'https://api.devin.ai/mcp/oauth/callback',
        'https://dust.tt/oauth/mcp/finalize',
        'https://eu.dust.tt/oauth/mcp/finalize',
        'https://app.dust.tt/oauth/mcp/finalize',
    ],
    allowLocalClients: true,
};

const noClients = { redirectUris: [], allowLocalClients: false };

exports.up = function (db, cb) {
    db.runSql(
        `
        INSERT INTO settings (name, content)
        SELECT 'remoteMcpAllowedClients',
            CASE WHEN EXISTS (SELECT 1 FROM settings WHERE name = 'remoteMcpServer')
                THEN '${JSON.stringify(previousDefaultClients)}'::json
                ELSE '${JSON.stringify(noClients)}'::json
            END
        ON CONFLICT (name) DO NOTHING;
        `,
        cb,
    );
};

// Keeps the list, because an admin may have changed it since.
exports.down = function (_db, cb) {
    cb();
};
