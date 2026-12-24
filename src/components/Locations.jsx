import { useRef } from 'react';
import { gsap, useGSAP, reduceMotion } from '../motion';
import { venues } from '../data/venues';
import { placePath } from '../data/pages';
import Lines from './Lines';
import SiteLink from './SiteLink';

const small = path => path.replace(/\.webp$/, '-sm.webp');

/*
  Photo boxes, one per address, each opening that place's own page.
  exclude: hide one place (used for "other addresses" on a place page).
*/
export default function Locations({
  exclude,
  showHead = true,
  eyebrow = 'Our Addresses',
  lines = ['Two addresses.', <em>One welcome.</em>]
}) {
  const ref = useRef(null);
  const list = venues.filter(v => v.id !== exclude);
  const pair = list.length === 2;
  const single = list.length === 1;
  const wide = pair || single;

  useGSAP(() => {
    if (reduceMotion) return;
    // Each photo opens from its centre like a pair of doors, settling from a slight zoom
    // Phones: shorter, and no brightness filter (filters are slow on low-end phones)
    const phone = window.matchMedia('(max-width: 900px)').matches;
    gsap.timeline({ scrollTrigger: { trigger: '.places', start: phone ? 'top 95%' : 'top 82%' } })
      .fromTo('.place',
        { clipPath: 'inset(0% 50% 0% 50%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', duration: phone ? 0.8 : 1.5, stagger: phone ? 0.1 : 0.18, ease: 'expo.inOut' })
      .from('.place__media', phone
        ? { scale: 1.15, duration: 1, stagger: 0.1, ease: 'expo.out' }
        : { scale: 1.3, filter: 'brightness(0.3)', duration: 2.2, stagger: 0.18, ease: 'expo.out' }, 0.1)
      .from('.place__num, .place__text', { opacity: 0, y: 30, duration: phone ? 0.7 : 1.2, stagger: 0.08, ease: 'expo.out' }, phone ? 0.4 : 0.9);
  }, { scope: ref });

  return (
    <section className={`locations${showHead ? '' : ' locations--bare'}`} id="locations" ref={ref}>
      {showHead && (
        <div className="locations__head">
          <p className="eyebrow">{eyebrow}</p>
          <Lines lines={lines} />
        </div>
      )}

      <div className={`places${pair ? ' places--pair' : single ? ' places--single' : ''}`}>
        {list.map(v => (
          <SiteLink to={placePath(v.id)} className="place" key={v.id}>
            <span className="place__media">
              {/* boxes turn landscape when there are one or two of them, and on smaller screens: use the wide photo there */}
              {/* phones get a 640px copy (a third of the bytes); loads straight away so it is ready before the reveal */}
              <picture>
                <source media="(max-width: 700px)" srcSet={small(v.cover.wide)} />
                {wide ? null : <source media="(max-width: 960px)" srcSet={v.cover.wide} />}
                <img src={wide ? v.cover.wide : v.cover.src} alt={v.cover.alt} decoding="async" />
              </picture>
            </span>
            <span className="place__num">{v.num}</span>
            <span className="place__text">
              <span className="place__type">{v.type}</span>
              <span className="place__name">{v.name}</span>
              <span className="place__go">Explore</span>
            </span>
          </SiteLink>
        ))}
      </div>
    </section>
  );
}
