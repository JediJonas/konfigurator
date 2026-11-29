import { expect, it } from 'vitest';
import { readHouseLink } from '../../src/app/storage/houseLink';
import { proposeChild } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';

/** Hus med en tillbyggnad, en skorsten och en kupa (45 × 30) på ett takfall där kuporna bara ryms på lägen mellan tiostegen. */
const HOUSE_HASH = '#hus=1.nZNRb4IwFIX_y32-LhQpcX02xsQse_CR8FCh0GbYmgKSZfG_L60ITIdLFl5KOf3uueeWJMQIoTy85KYtJWCECZwq3gjwu_0yGJ4kgT25fqtF1iijAb-gU3kjgREaIOTi5NZhFCB0vKq2QpWyAUbC4IJQWtPqHCa0cI62GmHxIwtB8LN4PwsruS6BrRBKfqimOxeEWuViYf2haUm27nvIjbGTkpG36DCLwhrdQIpevunlndK56SYHfE--SCWKUR7-Kb96uumXM3qXoex7di3Xaszg1b1LfhLAQPKqeDNGw7391FcgbL_rO8ikOmrx6Wq4_NaqbrjOBLCYjqV8DNaY4toVkoD2nNkgnNNjW1XK6BoYNJ0ZvRx49gE3wFw0vwOm81sFN8azuJ4zFgNkN9wAexT2MQ9CccDSn7dvOcQzOBv_DbZ7khKh8_MkTxK8m-Ym-scUBkaaImzbGjChcYQkijGkFAMkhGKQpt8';

it('behåller så stor ärvd storlek som ryms även när läget ligger mellan tiostegen', async () => {
  const house = await readHouseLink(HOUSE_HASH, gingerbreadDomain);
  if (!house) throw new Error('Länken gav inget hus');
  const proposal = proposeChild(house.design, gingerbreadDomain, { parentId: 'S1', socketId: 'roof-right', objectTypeId: 'gb.dormer' });
  expect(proposal.violations).toEqual([]);
  expect(proposal.instance.params).toMatchObject({ width: 40, wallHeight: 25 });
  expect(Math.abs(proposal.instance.attachment?.u ?? 0) % 10).toBe(5);
});
