import styles from './auth.module.css';

export default function AuthHero() {
  return (
    <div className={styles.hero}>
      <div>
        <div className={styles.word}>
          THULANA
          <span>_666</span>
        </div>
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
