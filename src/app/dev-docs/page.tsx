/**
 * Страница /dev-docs — как на скрине: синяя шапка, три колонки.
 * Без зависимостей, на чистом CSS-модуле. Тексты захардкожены
 * (документация не переводится через словари — как у оригинала).
 */
import Link from "next/link";
import { Icon } from "@/shared/ui/Icon";
import styles from "./DevDocs.module.css";

function TopBar() {
  return (
    <div className={styles.topBar}>
      <div className={styles.topInner}>
        <Link href="/dev-docs" className={styles.brand}>
          <span className={styles.brandMark}>◉</span> opensea <span>developers</span>
        </Link>
        <span className={styles.brandRight}>OpenSea</span>
      </div>
      <div className={styles.navBar}>
        <div className={styles.navInner}>
          <nav className={styles.tabs}>
            <Link href="/" className={styles.tab}><Icon name="grid" size={14} /> Home</Link>
            <Link href="/dev-docs" className={`${styles.tab} ${styles.tabActive}`}><Icon name="file" size={14} /> Docs</Link>
            <Link href="/dev-docs" className={`${styles.tab} ${styles.tabActive}`}>‹› API Endpoints</Link>
            <Link href="/help" className={styles.tab}><Icon name="chat" size={14} /> Announcements</Link>
          </nav>
          <span className={styles.searchFake}><Icon name="search" size={14} /> Search <kbd>CTRL-K</kbd></span>
        </div>
      </div>
    </div>
  );
}

function LeftNav() {
  return (
    <nav className={styles.leftNav}>
      <div className={styles.jumpTo}>JUMP TO <kbd>CTRL-/</kbd></div>
      <section>
        <h4>OpenSea API</h4>
        <a className={styles.active}>Overview</a>
        <a>API keys</a>
        <a>Authentication</a>
        <a>LLMs and agent discovery</a>
        <a className={styles.hasArrow}>Data and discovery</a>
        <a className={styles.hasArrow}>Marketplace and trading</a>
        <a className={styles.hasArrow}>Analytics and events</a>
      </section>
      <section>
        <h4>SDKs & Tools</h4>
        <a>Overview</a>
        <a>TypeScript SDK</a>
        <a>Stream API</a>
        <a>CLI</a>
        <a>MCP server</a>
        <a>Agent skill</a>
      </section>
    </nav>
  );
}

function Toc() {
  return (
    <nav className={styles.toc}>
      <a className={styles.tocActive}>What you can do</a>
      <a>Quick start</a>
      <a>Authentication</a>
      <a>Token-optimized responses for AI agents</a>
      <a>Rate limits</a>
      <a>Attribution</a>
      <a>SDKs & tools</a>
      <a className={styles.tocActive}>Get help</a>
    </nav>
  );
}

export default function DevDocsPage() {
  return (
    <div className={styles.page}>
      <TopBar />
      <div className={styles.body}>
        <LeftNav />
        <main className={styles.main}>
          <div className={styles.copyBar}>
            <button className={styles.copyBtn}><Icon name="file" size={14} /> Copy Page</button>
          </div>
          <h1>Overview</h1>
          <hr />
          <p>
            The OpenSea API gives you access to NFTs, tokens, and marketplace data across supported blockchains.
            Use it to fetch metadata, create and fulfill orders, track events, and build on top of the OpenSea ecosystem.
          </p>

          <h2>What you can do</h2>
          <p><b>Data and discovery</b>: Look up accounts, collections, NFTs, contracts, and tokens. Search across the OpenSea ecosystem.</p>
          <p><b>Marketplace and trading</b>: Create and fulfill listings and offers, cancel orders, get swap quotes, and build drop mint transactions.</p>
          <p><b>Analytics and events</b>: Query collection stats (floor price, volume, sales) and event streams (sales, transfers, listings, offers) filtered by collection, NFT, or account.</p>

          <h2>Quick start</h2>
          <ol>
            <li>Get an API key, either <a href="#">instantly via API</a> or through the <a href="#">developer portal</a>:
              <pre><code>{`# Get an instant free-tier key (no signup needed)
curl -X POST https://api.opensea.io/api/v2/auth/keys`}</code></pre>
            </li>
            <li>Make your first request:
              <pre><code>{`curl "https://api.opensea.io/api/v2/collections/doodles-official" \\
  -H "x-api-key: YOUR_API_KEY"`}</code></pre>
            </li>
          </ol>
          <p className={styles.note}>Ключ можно получить и через <Link href="/profile">профиль</Link> — скоро добавим выдачу ключей прямо на сайте.</p>
        </main>
        <Toc />
      </div>
    </div>
  );
}
