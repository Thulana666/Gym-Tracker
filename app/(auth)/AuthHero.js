import styles from './auth.module.css';

export default function AuthHero() {
  return (
    <div className={styles.hero}>
      <div>
        <h1 className={styles.logo}>
          <img src="/icons/logo-384.webp" alt="666 Fitness" width={192} height={192} />
        </h1>
        <p className={styles.tag}>Bodybuilding performance system</p>
      </div>
      <ul className={styles.facts}>
        <li>
          <b>01</b> Log every set, superset and dropset, even with no signal in the gym.
        </li>
        <li>
          <b>02</b> Double progression tells you when a weight has earned an increase.
        </li>
        <li>
          <b>03</b> Bodyweight, measurements, photos and food in one private place.
        </li>
      </ul>
    </div>
  );
}
