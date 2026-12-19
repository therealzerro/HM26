import fs from 'fs';
import path from 'path';
import { P1_CONSENT_VERSION, P1_COPY } from '../constants/p1Mail';
import { PRO_TIME } from '../constants/openTimes';
const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
describe('P1: the member\'s own switch', () => {
  it('the sentence agreed to is the one the database keeps, and it says what, when and how to stop', () => {
    expect(read('supabase/migrations/2026_12_19_p1_mail.sql')).toContain(`p_consent IS DISTINCT FROM '${P1_CONSENT_VERSION}'`);
    expect(P1_COPY.consent).toContain(PRO_TIME); expect(P1_COPY.consent).toMatch(/all three of today's boards/); expect(P1_COPY.consent).toMatch(/turn this off here or unsubscribe/);
  });
  it('mounted once, on the Pro profile', () => { expect(read('components/member/MemberAccount.tsx').match(/<P1Switch /g)).toHaveLength(1); });
  it('both workflows begin it, at their end', () => {
    expect(read('components/admin/DashboardView.tsx')).toMatch(/requestSiteBuild\('daily workflow'\);\s*listMailAfterWorkflow\(\);/);
    expect(read('supabase/functions/console-pro/index.ts')).toContain('if (step === WORKFLOW_STEPS) afterAnswer(armP1(');
  });
});
