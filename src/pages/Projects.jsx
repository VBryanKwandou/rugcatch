import { useI18n } from '../i18n/index.jsx';
import { Reveal, FlagIcon } from '../ui/bits.jsx';
import { Link } from '../router.jsx';

export default function Projects() {
  const { t } = useI18n();
  const steps = [
    [t('Fund a reward pool'), t('A project deposits its own token into a campaign wallet and sets the reward per player.')],
    [t('Pick the line-up'), t('Use the live trending and new-pool feed, or add your own token so players learn what a clean launch looks like.')],
    [t('Share one link'), t('Post the Blink or the play link instead of a reply-and-retweet giveaway.')],
    [t('Pay verified players'), t('Each claim is replayed on the server and settled on Solana, one wallet one claim, with the round written in the memo.')],
  ];
  return (
    <div className="projects">
      <section className="check-hero">
        <Reveal>
          <p className="eyebrow">{t('For projects')}</p>
          <h1>{t('Run your airdrop as a hunt, not a reply contest.')}</h1>
          <p className="section-sub">{t('Reply-to-earn giveaways reward whoever can run the most accounts. A Rugcatch campaign rewards people who can tell a risky token from a clean one, and leaves a public record of every payout.')}</p>
        </Reveal>
      </section>
      <section className="section">
        <div className="steps four">
          {steps.map(([title, body], i) => (
            <Reveal className="step" delay={i * 90} key={title}>
              <span className="step-n">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="section split">
        <Reveal className="split-copy">
          <h2>{t('What a campaign gets you')}</h2>
          <ul className="ticks">
            <li>{t('Players who spent a minute reading real token risk, not a minute copying a reply.')}</li>
            <li>{t('Server replay of every round and a time check, so scripted claims cost real effort.')}</li>
            <li>{t('One claim per wallet, enforced on chain by the reward balance.')}</li>
            <li>{t('A public payout list built from Solana memos that anyone can audit.')}</li>
          </ul>
        </Reveal>
        <Reveal className="split-panel" delay={100}>
          <h3>{t('Pilot status')}</h3>
          <p>{t('The pilot runs on Solana devnet with a test CATCH token. Mainnet campaigns would use the same flow with the project funding its own pool.')}</p>
          <div className="step-icons">{['mint', 'freeze', 'top10', 'thin', 'exit'].map((id) => <FlagIcon key={id} id={id} size={28} />)}</div>
          <Link to="/play" className="btn btn-primary">{t('Try the player side')}</Link>
        </Reveal>
      </section>
    </div>
  );
}
