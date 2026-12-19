// 위쪽 메뉴 막대: 휴대폰 메뉴 열고 닫기 (막대의 색·숨김은 css/guide.css 가 body 클래스를 보고 정함)
export function initHeader() {
  const body = document.body, btn = document.querySelector('.sh-menu'), menu = document.getElementById('siteMenu');
  if (!btn || !menu) return;
  const set = (open) => {
    body.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    menu.inert = !open;   // 닫혀 있을 땐 키보드로도 들어가지 않게
  };
  set(false);
  btn.addEventListener('click', () => set(!body.classList.contains('menu-open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });   // 메뉴를 고르면 닫힘
  addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) set(false); });
}
