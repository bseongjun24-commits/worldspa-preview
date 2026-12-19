function initReveal() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));
}

// 홈 맨 아래 바닥글: 분야별 페이지와 같은 것을 복사해 넣음
function initHomeFooter() {
  const slot = document.getElementById('homeFooter'), tpl = document.getElementById('pgFooter');
  if (!slot || !tpl) return;
  const foot = tpl.content.cloneNode(true);
  foot.querySelectorAll('.js-year').forEach((el) => { el.textContent = new Date().getFullYear(); });
  slot.append(foot);
}

export function initPage() {
  initHomeFooter();
  initReveal();
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const groups = all('.priceGroup'), tabs = all('#types button');
  function showRates(n) {
    tabs.forEach((tab,i) => {
      tab.setAttribute('aria-pressed',String(i===n));
      groups[i].hidden = i!==n;
    });
  }
  tabs.forEach((button,n) => button.onclick = () => showRates(n));
  showRates(0);
  $('.charges').classList.add('ready');
  const sheet = $('#rateSheet');
  $('.original').onclick = e => {
    if(!sheet.showModal) return;
    e.preventDefault();
    $('#rateSheet img').src=e.currentTarget.href;
    sheet.classList.remove('zoomed');
    $('#rateSheet .zoom').textContent='확대';
    sheet.showModal();
    $('#rateSheet section').scrollTo(0,0);
  };
  $('#rateSheet .close').onclick=()=>sheet.close();
  $('#rateSheet .zoom').onclick=function(){
    this.textContent=sheet.classList.toggle('zoomed')?'축소':'확대';
  };
  sheet.addEventListener('wheel', e => e.stopPropagation(), {passive:true});
}
