import { initInertia } from './inertia.js';
import { initStatus } from './page/status.js';
import { initPage } from './page/page.js';
import { initPages } from './page/pages.js';
import { initStory } from './page/story.js';
import { initIntro } from './intro/film.js';
import { initTouchSteps } from './touch-steps.js';

const body=document.body;
// 연결 상태나 모션 설정에 따라 오프닝 없이 이용 안내부터 표시.
function simpleView(){body.classList.remove('is-loading');body.classList.add('basic');document.querySelectorAll('.footer-links a[href="#top"]').forEach(a=>a.textContent='첫 화면으로 ↑');}
try{
 if (innerHeight < 540 || (navigator.connection && navigator.connection.saveData)) simpleView();
 initStatus();
 initPage();
 initPages();
 body.classList.add('active-site');
 if(body.classList.contains('basic')) simpleView();
 else {initIntro();initStory();initInertia();initTouchSteps();}
}catch(e){simpleView();console.warn('간편 화면으로 전환',e.message)}
