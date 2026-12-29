'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const all = sel => document.querySelectorAll(sel);
  const url = new URL(location.href);
  let preferred;
  try { preferred = localStorage.getItem('sf-language'); } catch { /* optional */ }
  let lang = (url.searchParams.get('lang') || preferred || navigator.language || 'en')
    .toLowerCase().startsWith('nl') ? 'nl' : 'en';
  const t = (en, nl) => lang === 'nl' ? nl : en;

  let recalled = false;
  function showRecall() {
    $('#recall').classList.toggle('recalled', recalled);
    $('#command span').textContent = recalled ? t('Send Pip','Stuur Pip') : t('Recall Pip','Roep Pip terug');
    $('#order').textContent = recalled
      ? t('Pip returns to you', 'Pip komt terug naar jou')
      : t('Pip attacks Cinder', 'Pip valt Cinder aan');
    $('#reaction').textContent = recalled
      ? t('Press L1 again to send Pip back into battle.', 'Druk opnieuw op L1 om Pip weer te laten vechten.')
      : t('Press L1 to call Pip away from Cinder.', 'Druk op L1 om Pip terug te roepen.');
  }
  $('#command').onclick = () => { recalled = !recalled; showRecall(); };

  // A self-paced reading exercise. Only the game runs the timing and combat logic.
  const beats = [
    { cue: ['Yellow bar', 'Gele balk'], answer: 'wait', tip: ['Cinder is winding up. Wait for red.', 'Cinder laadt op. Wacht tot de balk rood wordt.'],
      dodge: ['Too early. Save your dodge for red.', 'Te vroeg. Bewaar je ontwijking tot de balk rood wordt.'],
      punch: ['Cinder blocks early punches. Wait for red.', 'Cinder blokkeert een vroege stoot. Wacht op rood.'] },
    { cue: ['Dodge now', 'Ontwijk nu'], answer: 'dodge', tip: ['The bar is red. Which button takes Pip out of danger?', 'De balk is rood. Met welke knop ontwijkt Pip de aanval?'],
      wait: ['Cinder would hit Pip. Dodge with R1.', 'Cinder zou Pip raken. Ontwijk met R1.'],
      punch: ['Cinder is attacking. Use R1 first.', 'Cinder valt aan. Gebruik eerst R1.'] },
    { cue: ['Strike now', 'Sla nu'], answer: 'punch', tip: ['Pip dodged and is still in reach. Tap Cross once.', 'Pip ontweek de aanval en staat dichtbij. Tik één keer op Kruis.'],
      wait: ['The opening is short. Strike while Cinder recovers.', 'Je hebt even tijd. Sla toe terwijl Cinder bijkomt.'],
      dodge: ['Your dodge is recharging. Time to strike!', 'Je ontwijking laadt nog op. Sla nu toe!'] },
    { cue: ['First hit!', 'Eerste treffer!'], tip: ['One more counter like that wins round one. In game, wait for the next attack.', 'Nog één zo’n tegenstoot en je wint ronde 1. Wacht in het spel op de volgende aanval.'] }
  ];
  let step = 0;
  let mistake = '';
  function showCoach() {
    const beat = beats[step];
    $('#coach').dataset.step = step;
    $('#cue').textContent = t(...beat.cue);
    $('#prompt').textContent = t(...(beat[mistake] || beat.tip));
    all('.segments i').forEach((el, i) => el.classList.toggle('filled', i <= step));
    $('.answers').hidden = !beat.answer;
  }
  all('[data-action]').forEach(button => button.onclick = () => {
    mistake = button.dataset.action;
    if (mistake === beats[step].answer) { step++; mistake = ''; }
    showCoach();
    if (!beats[step].answer) $('#reset').focus({preventScroll: true});
  });
  $('#reset').onclick = () => {
    step = 0;
    mistake = '';
    showCoach();
    $('[data-action]').focus({preventScroll: true});
  };

  function render() {
    document.documentElement.lang = lang;
    document.title = 'Pip vs Cinder ' + $('#release').dataset.version + ' · SlyForge';
    all('[data-nl]').forEach(el => {
      el.dataset.en ??= el.textContent;
      el.textContent = t(el.dataset.en, el.dataset.nl);
    });
    all('[data-lang]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.lang === lang)));
    all('[data-home]').forEach(el => {
      const link = new URL(el.href);
      if (location.protocol === 'file:' && link.pathname.endsWith('/')) link.pathname += 'index.html';
      link.searchParams.set('lang', lang);
      el.href = link;
    });
    showRecall();
    showCoach();
  }

  all('[data-lang]').forEach(button => button.onclick = () => {
    lang = button.dataset.lang;
    try { localStorage.setItem('sf-language', lang); } catch { /* optional */ }
    if (location.protocol !== 'file:') {
      const here = new URL(location.href);
      here.searchParams.set('lang', lang);
      history.replaceState(null, '', here);
    }
    render();
  });
  render();
  all('.langs, #recall, #coach').forEach(el => el.hidden = false);
})();
