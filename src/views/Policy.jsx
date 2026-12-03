'use client';

import Page from '../components/Page';
import SiteLink from '../components/SiteLink';
import { policies, policyPath, POLICY_UPDATED } from '../data/policies';

/* One policy page: Terms, Privacy, Cancellation & Refund or Contact */
export default function Policy({ slug }) {
  const policy = policies.find(p => p.slug === slug);
  return (
    <Page>
      <article className="policy">
        <p className="policy__kicker">SKR Sivabhagya</p>
        <h1 className="policy__title">{policy.title}</h1>
        <p className="policy__date">Last updated {POLICY_UPDATED}</p>
        {policy.sections.map(([heading, body]) => (
          <section key={heading} className="policy__sec">
            <h2>{heading}</h2>
            <p>{body}</p>
          </section>
        ))}
        <nav className="policy__more" aria-label="Policies">
          {policies.filter(p => p.slug !== slug).map(p => (
            <SiteLink key={p.slug} to={policyPath(p.slug)}>{p.title}</SiteLink>
          ))}
        </nav>
      </article>
    </Page>
  );
}
