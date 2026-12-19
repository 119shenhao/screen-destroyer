import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Pages deploys verified production assets after any authorized preview build',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 const build=workflow.indexOf('name: Build isolated developer preview');
 const restore=workflow.indexOf('name: Restore verified production assets');
 const stamp=workflow.indexOf('name: Stamp exact release');
 const upload=workflow.indexOf('name: Upload validated production game');
 assert(build>=0 && build<restore && restore<stamp && stamp<upload);
 const preview=workflow.slice(build,restore);
 assert(preview.includes("inputs.owner_approved == true") && preview.includes("inputs.validation_level == 'L2'") && preview.includes("inputs.validation_level == 'L3'"));
 assert(preview.includes('mv dist "$RUNNER_TEMP/sd-production-dist"'));
 assert(workflow.slice(restore,stamp).includes('mv "$RUNNER_TEMP/sd-production-dist" dist'));
 assert(workflow.slice(stamp,upload).includes('node scripts/check-developer-artifact.mjs'));
});
