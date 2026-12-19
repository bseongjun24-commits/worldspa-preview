// 한국 현지 시간을 UTC 필드로 읽으면 방문자 기기의 시간대에 영향을 받지 않는다.
function spaStatus(now) {
  const local = new Date(now.getTime() + 9 * 3600000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), date = local.getUTCDate();
  const hour = local.getUTCHours();

  function lastWednesday(month) {
    const last = new Date(Date.UTC(y, month + 1, 0));
    last.setUTCDate(last.getUTCDate() - (last.getUTCDay() + 4) % 7);
    return last;
  }

  const rest = lastWednesday(m).getUTCDate();
  const off = date === rest;
  const next = lastWednesday(m + (date >= rest ? 1 : 0));
  const sauna = !off && hour >= 5;
  const gym = sauna && hour < 23;
  const state = off ? '오늘 정기휴무' : !sauna ? '오전 5시 개장' : gym ? '모두 영업 중' : '사우나만 영업 중';
  return {sauna, gym, off, state, next, local};
}

export function initStatus() {
  const id = name => document.getElementById(name);
  function refresh() {
    const {sauna,gym,off,state,next} = spaStatus(new Date());
    const key = off ? 'off' : !sauna ? 'closed' : gym ? 'open' : 'soon';
    const status = id('fStatus');
    status.dataset.state = document.body.dataset.state = key;
    status.querySelector('.status-text').textContent = gym ? '영업 중' : state;
    id('todayState').textContent = off ? '오늘은 정기휴무입니다' : !sauna ? '오전 5시에 문을 열어요' : gym ? '지금 영업 중이에요' : '사우나만 영업 중이에요';
    id('todaySub').textContent = off ? '내일 오전 5시부터 이용하실 수 있습니다.' : !sauna ? '사우나와 헬스 모두 오전 5시에 시작합니다.' : gym ? '부산 동구 초량동 · 지하 600m 천연 광천수' : '헬스는 밤 11시에 마감했습니다.'
    id('nextOff').textContent = '다음 휴무 ' + (next.getUTCMonth()+1) + '월 ' + next.getUTCDate() + '일';
  }
  refresh();
  setInterval(refresh,15000);
  document.addEventListener('visibilitychange',refresh);
}
