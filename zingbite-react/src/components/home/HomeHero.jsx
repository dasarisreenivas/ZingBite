import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useInView } from 'motion/react';
import { ArrowRight, MapPin, ChefHat, Bike, House } from 'lucide-react';
import './HomeHero.css';

export default function HomeHero({ title, subtitle }) {
  const journey = useRef(null);
  const inView = useInView(journey, { once: true, amount: 0.5 });
  return (
    <section className="meal-hero" aria-labelledby="meal-hero-title">
      <div className="meal-hero-layout">
        <div className="meal-hero-copy">
          <p className="meal-hero-eyebrow">Food delivery</p>
          <h1 id="meal-hero-title">{!title || title === 'Your next meal starts here.' ? <>Your next meal <em>starts here.</em></> : title}</h1>
          <p className="meal-hero-description">
            {subtitle || 'Find a restaurant, choose your food, and follow your order from the kitchen to your door.'}
          </p>
          <div className="meal-hero-actions">
            <a className="meal-hero-order" href="#restaurants">
              Browse restaurants <ArrowRight size={19} aria-hidden="true" />
            </a>
            <Link className="meal-hero-track" to="/track-order">
              <MapPin size={17} aria-hidden="true" /> Track your order
            </Link>
          </div>
        </div>
        <div className="meal-hero-art" aria-hidden="true">
          <img
            src={`${import.meta.env.BASE_URL}images/hero-burger-layers.webp`}
            alt=""
            fetchPriority="high"
            width="1254"
            height="1254"
          />
        </div>
        <ol ref={journey} className="meal-journey" aria-label="How delivery works" data-visible={inView}>
          <li><ChefHat aria-hidden="true" />Preparing</li>
          <li><Bike aria-hidden="true" />On the way</li>
          <li><House aria-hidden="true" />Delivered</li>
        </ol>
      </div>
    </section>
  );
}
