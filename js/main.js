import { initInertia } from './inertia.js?v=mxu70r4i';
import { initStatus } from './page/status.js?v=mxu70r4i';
import { initPage } from './page/page.js?v=mxu70r4i';
import { initPages } from './page/pages.js?v=mxu70r4i';
import { initStory } from './page/story.js?v=mxu70r4i';
import { initIntro } from './intro/film.js?v=mxu70r4i';
import { initMobileIntro } from './mobile-intro.js?v=mxu70r4i';
import { initHeader } from './page/header.js?v=mxu70r4i';

const body=document.body;
// 연결 상태나 모션 설정에 따라 오프닝 없이 이용 안내부터 표시.
function simpleView(){body.classList.remove('is-loading');body.classList.add('basic');document.querySelectorAll('.footer a[href="#top"]').forEach(a=>a.textContent='첫 화면으로 ↑');}
try{
 if (innerHeight < 540 || (navigator.connection && navigator.connection.saveData)) simpleView();
 initHeader();
 initStatus();
 initPage();
 initPages();
 body.classList.add('active-site');
 if(body.classList.contains('basic')) simpleView();
 else {initIntro();initStory();initInertia();initMobileIntro();}
}catch(e){simpleView();console.warn('간편 화면으로 전환',e.message)}
