'use strict';

exports.up = function (db, cb) {
    db.runSql(
        `
        DELETE FROM client_sdk_usage;
        ALTER TABLE client_sdk_usage DROP CONSTRAINT client_sdk_usage_pkey;
        ALTER TABLE client_sdk_usage ADD COLUMN token_projects_hash text NOT NULL;
        ALTER TABLE client_sdk_usage ADD PRIMARY KEY (environment, token_projects_hash, app_name, sdk_name, sdk_version, spec_version, edge_spec_version);
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(
        `
        DELETE FROM client_sdk_usage;
        ALTER TABLE client_sdk_usage DROP CONSTRAINT client_sdk_usage_pkey;
        ALTER TABLE client_sdk_usage DROP COLUMN token_projects_hash;
        ALTER TABLE client_sdk_usage ADD PRIMARY KEY (environment, token_projects, app_name, sdk_name, sdk_version, spec_version, edge_spec_version);
        `,
        cb,
    );
};
