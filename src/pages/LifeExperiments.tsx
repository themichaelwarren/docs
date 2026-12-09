import { useEffect } from 'react';
import { Crumbs } from '../components/bits';
import { useLang, useT } from '../i18n/lang';

/** Life Experiments, as it stood on honestpeople.org in 2011: the things given up (with dates), then the ones under consideration. */
const DONE: [string, string, string, string][] = [
  ['no haircuts', '散髪しない', 'May 2011 – ongoing', '2011年5月〜継続中'],
  ['no soap/shampoo', '石けん・シャンプーを使わない', 'January 2011 – ongoing', '2011年1月〜継続中'],
  ['no fan/a.c.', '扇風機・エアコンを使わない', 'summer 2010 – ongoing', '2010年夏〜継続中'],
  ['no refrigerator', '冷蔵庫を使わない', 'June, July, August 2010', '2010年6〜8月'],
  ['no car', '車を持たない', 'November 2007 – July 2009', '2007年11月〜2009年7月'],
  ['no cell phone', '携帯電話を持たない', 'March 2007', '2007年3月'],
];

const CONSIDERING: [string, string][] = [
  ['self imposed uniform', '自分で決めた制服'],
  ['no garbage (i.e. keep everything)', 'ゴミを出さない（つまり全部取っておく）'],
  ['no chocolate', 'チョコレートなし'],
  ['no rice', 'お米なし'],
  ['no restaurants', '外食しない'],
  ['no utensils', '食器を使わない'],
  ['no shoes', '靴を履かない'],
  ['no baggage', '荷物を持たない'],
  ['no music', '音楽なし'],
  ['no computer', 'パソコンなし'],
  ['no purchases', '買い物をしない'],
  ['no debt (fighting it now!)', '借金なし（今まさに返済中！）'],
  ['no internet', 'インターネットなし'],
  ['no complaining', '文句を言わない'],
  ['no plastic bottles', 'ペットボトルなし'],
  ['no address', '住所を持たない'],
  ['no talking', 'しゃべらない'],
  ['real food diet', 'ちゃんとした食べ物だけ食べる'],
  ['trade-up challenge', 'わらしべ長者チャレンジ'],
  ['only walking (true localizing)', '歩くだけ（本当の地元暮らし）'],
];

export default function LifeExperiments() {
  const t = useT();
  const ja = useLang() === 'ja';
  const title = ja ? '生活実験' : 'Life Experiments';
  useEffect(() => {
    document.title = `${title} — ${t.siteTitle}`;
  }, [title, t.siteTitle]);
  return (
    <article className="life">
      <Crumbs trail={[{ label: title }]} />
      <header className="page-head">
        <h1>{title}</h1>
        <p className="dim">{ja ? '2011年、honestpeople.org に載せていたリスト。' : 'As listed on honestpeople.org in 2011.'}</p>
      </header>
      <h2>{ja ? '実施中・実施済み' : 'Ongoing & completed'}</h2>
      <dl className="life-list">
        {DONE.map(([en, j, when, whenJa]) => (
          <div key={en}>
            <dt>{ja ? j : en}</dt>
            <dd className="dim">{ja ? whenJa : when}</dd>
          </div>
        ))}
      </dl>
      <h2>{ja ? '検討中' : 'Considering'}</h2>
      <ul className="life-list">
        {CONSIDERING.map(([en, j]) => (
          <li key={en}>{ja ? j : en}</li>
        ))}
      </ul>
    </article>
  );
}
