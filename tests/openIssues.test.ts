import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSummary, withOpenIssues } from '../src/components/orders/openIssues';
import { openIssuesAt, type DriverOrder, type DriverRoute, type DriverVisit } from '../src/portal/driverDayPlan';

const visit = (id: string, stop_id: string, status = 'PLANNED') => ({ id, stop_id, status }) as DriverVisit;
const order = { id: 'o1', stops: [{ id: 'p1' }, { id: 'd1' }] } as DriverOrder;
const route = (stops: DriverVisit[]) => ({ stops, open_issues: [{ order_id: 'o1', stop_id: 'p1', summary: 'Damaged items' }, { order_id: 'o2', stop_id: null, summary: 'Incorrect address' }] }) as DriverRoute;

test('open issues show only before the visit that completes their order', () => {
  const pickup = visit('v1', 'p1'), dropoff = visit('v2', 'd1');
  assert.deepEqual(openIssuesAt(route([pickup, dropoff]), order, pickup), [], 'the drop-off is still to come');
  assert.deepEqual(openIssuesAt(route([{ ...pickup, status: 'COMPLETED' }, dropoff, visit('v3', 'x9')]), order, dropoff), ['Damaged items'], 'other orders’ stops and issues are left out');
});

test('the confirmation names open issues and says completing resolves them', () => {
  const base = { title: 'Complete delivery for DTO-1?', message: 'This can’t be undone.', confirmLabel: 'Complete delivery' };
  assert.equal(withOpenIssues(base, []), base);
  const asked = withOpenIssues(base, ['Damaged items', 'Incorrect address']);
  assert.deepEqual(asked.items, ['Damaged items', 'Incorrect address']);
  assert.match(asked.message, /^These 2 reported issues are still open\. Make sure they are resolved; completing marks them resolved automatically\. This can’t be undone\.$/);
  assert.equal(issueSummary('Damaged items; Traffic delay\n\nBox crushed'), 'Damaged items; Traffic delay');
  assert.equal(issueSummary(''), 'Reported issue');
});
