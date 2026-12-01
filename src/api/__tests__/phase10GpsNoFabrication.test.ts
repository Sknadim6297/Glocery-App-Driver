import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(__dirname, '../..');

function readSrc(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('No fabricated live GPS coordinates in app sources', () => {
  it('duty check-in / checkout / stage / complete do not hardcode Mayapur coords', () => {
    const files = [
      'app/duty/check-in.tsx',
      'components/sidebar/DriverSidebar.tsx',
      'context/DemoOrdersContext.tsx',
    ];
    for (const file of files) {
      const src = readSrc(file);
      assert.doesNotMatch(src, /23\.4241/);
      assert.doesNotMatch(src, /88\.388/);
      assert.doesNotMatch(src, /STAGE_CLIENT_LAT/);
      assert.doesNotMatch(src, /COMPLETE_CLIENT_LAT/);
      assert.match(src, /readDeviceGpsFix/);
    }
  });
});
