import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import alias, { type Alias } from '@rollup/plugin-alias';
import { babel, type RollupBabelInputPluginOptions } from '@rollup/plugin-babel';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { type Plugin, rollup } from 'rollup';
import { compileAsync } from 'sass';
import { z } from 'zod';

const EXTENSIONS = ['.js', '.ts', '.tsx'];
const BABEL_OPTIONS = {
    babelrc: false,
    configFile: false,
    babelHelpers: 'bundled',
    exclude: 'node_modules/**',
    include: ['**/*'],
    extensions: EXTENSIONS,
    targets: {
        browsers: ['baseline 2022'],
    },
    presets: [
        [
            '@babel/preset-env',
            {
                // Rollup bundles modules; Babel only transpiles syntax for target browsers.
                modules: false,
            },
        ],
        '@babel/preset-typescript',
    ],
    overrides: [
        {
            test: /\.tsx$/,
            plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'classic', pragma: 'h', pragmaFrag: 'Fragment' }]],
        },
    ],
} satisfies RollupBabelInputPluginOptions;

const MetadataSchema = z.strictObject({
    name: z.string(),
    description: z.string(),
    version: z.string(),
    author: z.string(),
    license: z.string().optional(),
    licenseFile: z.string().optional(),
    namespace: z.string(),
    homepageURL: z.string().optional(),
    supportURL: z.string().optional(),
    downloadURL: z.string(),
    updateURL: z.string(),
    match: z.array(z.string()),
    exclude: z.array(z.string()).optional(),
    supportedSites: z.array(z.string()).optional(),
    discontinued: z.boolean().optional(),
    connect: z.array(z.string()).optional(),
    require: z.array(z.string()).optional(),
    resource: z.array(z.string()).optional(),
    grant: z.array(z.string()).optional(),
    runAt: z.string().optional(),
    icon: z.string().optional(),
    changelogURL: z.string().optional(),
    featureHistory: z.array(z.strictObject({ versionAdded: z.string(), description: z.string() })).optional(),
});

type UserscriptMetadata = z.infer<typeof MetadataSchema>;

const jsxRenderer: Plugin = {
    name: 'dom-chef-jsx',
    transform(code, id) {
        if (!id.endsWith('.tsx')) return null;
        return `import { h, Fragment } from 'dom-chef';\n${code}`;
    },
};

const scss: Plugin = {
    name: 'scss',
    async load(id) {
        if (!id.endsWith('.scss')) return null;
        const { css, loadedUrls } = await compileAsync(id, { style: 'compressed' });
        for (const url of loadedUrls) {
            if (url.protocol === 'file:') this.addWatchFile(fileURLToPath(url));
        }
        return `export default ${JSON.stringify(css)};`;
    },
};

function userscriptConstants(userscriptName: string, metadata: UserscriptMetadata): Plugin {
    const constants = new Map([
        ['consts:userscript-id', JSON.stringify(userscriptName)],
        ['consts:changelog-url', JSON.stringify(metadata.changelogURL ?? '')],
        ['consts:userscript-feature-history', JSON.stringify(metadata.featureHistory ?? [])],
    ]);

    return {
        name: 'userscript-constants',
        resolveId(id) {
            return constants.has(id) ? `\0${id}` : null;
        },
        load(id) {
            const value = id.startsWith('\0') ? constants.get(id.slice(1)) : undefined;
            return value === undefined ? null : `export default ${value};`;
        },
    };
}

async function buildUserscript(userscriptName: string): Promise<void> {
    console.log(`Building ${userscriptName}`);

    const inputPath = path.resolve('./src/userscripts', userscriptName, 'index.ts');

    // Check if the input file exists
    try {
        await fs.access(inputPath);
    } catch {
        throw new Error(`No index.ts found in src/userscripts/${userscriptName}/`);
    }

    const metadataPath = path.resolve('./src/userscripts', userscriptName, 'meta.json');
    const metadata = MetadataSchema.parse(JSON.parse(await fs.readFile(metadataPath, 'utf8')));
    const bundle = await rollup({
        input: inputPath,
        plugins: [
            alias({
                entries: [
                    {
                        find: '~',
                        replacement: path.resolve('./src'),
                    },
                ] satisfies Alias[],
            }),
            nodeResolve({
                extensions: EXTENSIONS,
            }),
            commonjs(),
            userscriptConstants(userscriptName, metadata),
            scss,
            babel(BABEL_OPTIONS),
            jsxRenderer,
        ],
    });

    const { output } = await bundle.generate({
        format: 'iife',
        name: 'Userscript',
    });
    await bundle.close();

    // Generate userscript header
    const header = generateUserscriptHeader(metadata);
    const licenseNotice = metadata.licenseFile
        ? `/*\n${(await fs.readFile(path.resolve('./src', metadata.licenseFile), 'utf8')).trimEnd()}\n*/\n\n`
        : '';

    // Combine header and code
    const finalCode = `${header}\n\n${licenseNotice}${output[0].code}`;

    // Write the userscript file
    const outputPath = path.resolve('./dist', `${userscriptName}.user.js`);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, finalCode, 'utf8');

    console.log(`Built ${userscriptName}.user.js`);
}

function generateUserscriptHeader(metadata: UserscriptMetadata): string {
    const lines = ['==UserScript=='];

    lines.push(`@name         ${metadata.name}`);
    lines.push(`@description  ${metadata.description}`);
    lines.push(`@version      ${metadata.version}`);
    lines.push(`@author       ${metadata.author}`);
    if (metadata.license) lines.push(`@license      ${metadata.license}`);
    lines.push(`@namespace    ${metadata.namespace}`);
    if (metadata.homepageURL) lines.push(`@homepageURL  ${metadata.homepageURL}`);
    if (metadata.supportURL) lines.push(`@supportURL   ${metadata.supportURL}`);
    lines.push(`@downloadURL  ${metadata.downloadURL}`);
    lines.push(`@updateURL    ${metadata.updateURL}`);

    metadata.match.forEach(pattern => {
        lines.push(`@match        ${pattern}`);
    });
    metadata.exclude?.forEach(pattern => {
        lines.push(`@exclude      ${pattern}`);
    });

    if (metadata.connect) {
        metadata.connect.forEach(host => {
            lines.push(`@connect      ${host}`);
        });
    }

    if (metadata.require) {
        metadata.require.forEach(url => {
            lines.push(`@require      ${url}`);
        });
    }
    metadata.resource?.forEach(resource => {
        lines.push(`@resource     ${resource}`);
    });

    if (metadata.grant) {
        metadata.grant.forEach(grant => {
            lines.push(`@grant        ${grant}`);
        });
    }

    if (metadata.runAt) {
        lines.push(`@run-at       ${metadata.runAt}`);
    }

    if (metadata.icon) {
        lines.push(`@icon         ${metadata.icon}`);
    }

    lines.push('==/UserScript==');

    return lines.map(line => `// ${line}`).join('\n');
}

async function main(): Promise<void> {
    try {
        // Get all userscript directories
        const srcDir = './src/userscripts';
        const entries = await fs.readdir(srcDir, { withFileTypes: true });
        const userscriptDirs = entries.filter(entry => entry.isDirectory()).map(entry => entry.name);

        if (userscriptDirs.length === 0) {
            console.log('No userscript directories found in src/userscripts/');
            return;
        }

        // Build each userscript
        for (const userscriptName of userscriptDirs) {
            await buildUserscript(userscriptName);
        }

        console.log('Build completed successfully!');
    } catch (error) {
        console.error('Build failed:', error);
        process.exit(1);
    }
}

await main();
