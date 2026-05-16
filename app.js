import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, set, get, child, onValue, remove } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyAEa3FQkrWWL1Ke6jEUG4y4orkJdMKaZdo",
    authDomain: "knuh-obituary.firebaseapp.com",
    projectId: "knuh-obituary",
    storageBucket: "knuh-obituary.firebasestorage.app",
    messagingSenderId: "162079917818",
    appId: "1:162079917818:web:7da02527cda69da09ceb43",
    databaseURL: "https://knuh-obituary-default-rtdb.firebaseio.com" // 기본 URL 명시
};

// 파이어베이스 초기화
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// 상태 관리
let obituaries = [];
let currentObituaryId = null;

// 실시간 데이터 동기화
const obituariesRef = ref(db, 'obituaries');
onValue(obituariesRef, (snapshot) => {
    obituaries = [];
    if (snapshot.exists()) {
        snapshot.forEach((childSnapshot) => {
            obituaries.push(childSnapshot.val());
        });
    }
    // 메인 화면일 경우 즉시 리스트 갱신
    if (window.location.hash === '#main') {
        renderMainList();
    }
});

// DOM 요소
const views = document.querySelectorAll('.view');
const appContainer = document.getElementById('app');
const obituaryListEl = document.getElementById('obituary-list');
const formObituary = document.getElementById('form-obituary');
const familyListContainer = document.getElementById('family-list-container');
const accountListContainer = document.getElementById('account-list-container');
const toastMessage = document.getElementById('toast-message');

// 관계 옵션
const RELATIONS = ['아들', '딸', '자부', '사위', '손자', '손녀', '배우자', '형제', '기타'];
const BANKS = ['농협', '국민', '신한', '우리', '하나', '기업', '카카오뱅크', '토스뱅크', '새마을금고', '우체국', '대구', '부산', '경남', '광주', '전북', '제주', '신협', '수협', '기타'];

// 관리자 비밀번호 설정
const ADMIN_PASSWORD = "zxcv6464+";

// ==========================================
// 라우팅 및 뷰 전환
// ==========================================
function navigate() {
    const hash = window.location.hash || '#intro';
    
    // 관리자 전용 화면 접근 시 비밀번호 확인
    if (hash === '#main' || hash === '#create' || hash.startsWith('#manage-') || hash.startsWith('#edit-')) {
        const isAdmin = sessionStorage.getItem('isAdmin');
        if (!isAdmin) {
            const pwd = prompt('직원 전용 화면입니다. 관리자 비밀번호를 입력하세요.');
            if (pwd === ADMIN_PASSWORD) {
                sessionStorage.setItem('isAdmin', 'true');
            } else {
                alert('비밀번호가 일치하지 않습니다.');
                window.location.hash = '#intro';
                return;
            }
        }
    }
    
    // 모든 뷰 숨기기
    views.forEach(view => view.classList.remove('active'));
    
    if (hash === '#intro') {
        document.getElementById('view-intro').classList.add('active');
        // 2초 후 메인으로 자동 전환 (관리자 권한이 있는 경우만 메인으로, 없으면 인트로 유지)
        if (!navigate.introPlayed) {
            navigate.introPlayed = true;
            setTimeout(() => {
                if (window.location.hash === '' || window.location.hash === '#intro') {
                    if (sessionStorage.getItem('isAdmin')) {
                        window.location.hash = '#main';
                    }
                }
            }, 2000);
        }
    } else if (hash === '#main') {
        document.getElementById('view-main').classList.add('active');
        renderMainList();
    } else if (hash === '#create') {
        document.getElementById('view-create').classList.add('active');
        document.getElementById('form-header-title').textContent = '부고장 작성';
        resetForm();
    } else if (hash.startsWith('#manage-')) {
        document.getElementById('view-manage').classList.add('active');
        currentObituaryId = hash.split('-')[1];
        renderManageView();
    } else if (hash.startsWith('#edit-')) {
        document.getElementById('view-create').classList.add('active');
        document.getElementById('form-header-title').textContent = '부고장 수정';
        currentObituaryId = hash.split('-')[1];
        loadFormForEdit(currentObituaryId);
    } else if (hash.startsWith('#obituary-')) {
        document.getElementById('view-detail').classList.add('active');
        const id = hash.split('-')[1];
        renderDetailView(id);
    }
}

// 해시 변경 감지
window.addEventListener('hashchange', navigate);

// 초기 실행
window.addEventListener('DOMContentLoaded', () => {
    navigate();
    
    document.getElementById('view-intro').addEventListener('click', () => {
        window.location.hash = '#main';
    });
});

// ==========================================
// 메인 화면 (목록 렌더링)
// ==========================================
function renderMainList() {
    obituaryListEl.innerHTML = '';
    
    if (obituaries.length === 0) {
        obituaryListEl.innerHTML = '<li style="justify-content: center; color: #999;">생성된 부고장이 없습니다.</li>';
        return;
    }
    
    // 최신순 정렬
    [...obituaries].reverse().forEach(item => {
        const li = document.createElement('li');
        li.textContent = `${item.room} 故 ${item.name}`;
        li.addEventListener('click', () => {
            window.location.hash = `#manage-${item.id}`;
        });
        obituaryListEl.appendChild(li);
    });
}

document.getElementById('btn-create-new').addEventListener('click', () => {
    window.location.hash = '#create';
});

// ==========================================
// 작성 폼 화면
// ==========================================

// 가족 항목 추가
function addFamilyRow(relation = '아들', names = '') {
    const row = document.createElement('div');
    row.className = 'dynamic-row family-row-input';
    
    let selectHtml = `<select class="family-relation" required>`;
    RELATIONS.forEach(rel => {
        const selected = relation === rel ? 'selected' : '';
        selectHtml += `<option value="${rel}" ${selected}>${rel}</option>`;
    });
    if (!RELATIONS.includes(relation) && relation) {
        selectHtml += `<option value="${relation}" selected>${relation}</option>`;
    }
    selectHtml += `</select>`;

    row.innerHTML = `
        ${selectHtml}
        <input type="text" class="family-names-input" placeholder="이름 (예: 홍수박, 홍레몬)" value="${names}" required>
        <button type="button" class="btn-remove" onclick="this.parentElement.remove()">×</button>
    `;
    familyListContainer.appendChild(row);
}

// 계좌 항목 추가
function addAccountRow(name = '', bank = '', number = '') {
    const row = document.createElement('div');
    row.className = 'dynamic-row account-row-input';
    
    let selectHtml = `<select class="account-bank" required><option value="">은행</option>`;
    BANKS.forEach(b => {
        const selected = bank === b ? 'selected' : '';
        selectHtml += `<option value="${b}" ${selected}>${b}</option>`;
    });
    selectHtml += `</select>`;

    row.innerHTML = `
        <input type="text" class="account-name" placeholder="관계/이름 (예: 아들 홍수박)" value="${name}" style="flex: 1;" required>
        ${selectHtml}
        <input type="text" class="account-number-input" placeholder="계좌번호 (-제외)" value="${number}" style="flex: 1.5;" required>
        <button type="button" class="btn-remove" onclick="this.parentElement.remove()">×</button>
    `;
    accountListContainer.appendChild(row);
}

document.getElementById('btn-add-family').addEventListener('click', () => addFamilyRow());
document.getElementById('btn-add-account').addEventListener('click', () => addAccountRow());

// 폼 초기화
function resetForm() {
    formObituary.reset();
    document.getElementById('input-id').value = '';
    familyListContainer.innerHTML = '';
    accountListContainer.innerHTML = '';
    
    addFamilyRow('아들', '');
    addAccountRow('', '', '');
}

// 수정용 폼 로드
async function loadFormForEdit(id) {
    let ob = obituaries.find(item => item.id === id);
    if (!ob) {
        // 로컬에 없으면 서버에서 가져오기
        const snapshot = await get(child(ref(db), `obituaries/${id}`));
        if (snapshot.exists()) {
            ob = snapshot.val();
        } else {
            return;
        }
    }
    
    document.getElementById('input-id').value = ob.id;
    document.getElementById('input-room').value = ob.room;
    document.getElementById('input-name').value = ob.name;
    document.getElementById('input-expression').value = ob.expression;
    document.getElementById('input-casket-date').value = ob.casketDate;
    document.getElementById('input-casket-time').value = ob.casketTime;
    document.getElementById('input-funeral-date').value = ob.funeralDate;
    document.getElementById('input-funeral-time').value = ob.funeralTime;
    document.getElementById('input-address').value = ob.addressBase;
    
    familyListContainer.innerHTML = '';
    if (ob.family && ob.family.length > 0) {
        ob.family.forEach(f => addFamilyRow(f.relation, f.names));
    } else {
        addFamilyRow();
    }
    
    accountListContainer.innerHTML = '';
    if (ob.accounts && ob.accounts.length > 0) {
        ob.accounts.forEach(a => addAccountRow(a.name, a.bank, a.number));
    } else {
        addAccountRow();
    }
}

// 폼 제출 (저장/수정 - Firebase 전송)
formObituary.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const idInput = document.getElementById('input-id').value;
    const isEdit = !!idInput;
    const id = isEdit ? idInput : Date.now().toString();
    
    const familyRows = document.querySelectorAll('.family-row-input');
    const family = [];
    familyRows.forEach(row => {
        family.push({
            relation: row.querySelector('.family-relation').value,
            names: row.querySelector('.family-names-input').value.trim()
        });
    });

    const accountRows = document.querySelectorAll('.account-row-input');
    const accounts = [];
    accountRows.forEach(row => {
        accounts.push({
            name: row.querySelector('.account-name').value.trim(),
            bank: row.querySelector('.account-bank').value,
            number: row.querySelector('.account-number-input').value.trim()
        });
    });
    
    const obData = {
        id: id,
        room: document.getElementById('input-room').value,
        name: document.getElementById('input-name').value.trim(),
        expression: document.getElementById('input-expression').value,
        casketDate: document.getElementById('input-casket-date').value,
        casketTime: document.getElementById('input-casket-time').value,
        funeralDate: document.getElementById('input-funeral-date').value,
        funeralTime: document.getElementById('input-funeral-time').value,
        addressBase: document.getElementById('input-address').value.trim(),
        family: family,
        accounts: accounts
    };

    // Firebase에 데이터 쓰기
    set(ref(db, 'obituaries/' + id), obData)
        .then(() => {
            showToast(isEdit ? '수정되었습니다.' : '부고장이 생성되었습니다.');
            window.location.hash = '#main';
        })
        .catch((error) => {
            showToast('저장 중 오류가 발생했습니다.');
            console.error(error);
        });
});

// ==========================================
// 관리 화면
// ==========================================
async function renderManageView() {
    let ob = obituaries.find(item => item.id === currentObituaryId);
    if (!ob) {
        const snapshot = await get(child(ref(db), `obituaries/${currentObituaryId}`));
        if (snapshot.exists()) {
            ob = snapshot.val();
        } else {
            window.location.hash = '#main';
            return;
        }
    }
    
    document.getElementById('manage-info').innerHTML = `
        <h3>${ob.room} 故 ${ob.name}</h3>
        <p style="color: #666; margin-top: 10px;">작성: ${new Date(parseInt(ob.id)).toLocaleString('ko-KR')}</p>
    `;

    // QR 코드 이미지 업데이트
    const baseUrl = window.location.href.split('#')[0];
    const link = `${baseUrl}#obituary-${currentObituaryId}`;
    const qrImage = document.getElementById('qr-image');
    if (qrImage) {
        qrImage.src = `https://quickchart.io/qr?text=${encodeURIComponent(link)}&size=200&margin=1`;
    }
}

document.getElementById('btn-view-obituary').addEventListener('click', () => {
    window.location.hash = `#obituary-${currentObituaryId}`;
});

document.getElementById('btn-edit-obituary').addEventListener('click', () => {
    window.location.hash = `#edit-${currentObituaryId}`;
});

// Firebase 데이터 삭제
document.getElementById('btn-delete-obituary').addEventListener('click', () => {
    if (confirm('정말 이 부고장을 삭제하시겠습니까? 삭제 후에는 링크로 접속할 수 없습니다.')) {
        remove(ref(db, 'obituaries/' + currentObituaryId))
            .then(() => {
                showToast('삭제되었습니다.');
                window.location.hash = '#main';
            })
            .catch((error) => {
                showToast('삭제 중 오류가 발생했습니다.');
                console.error(error);
            });
    }
});

document.getElementById('btn-copy-link').addEventListener('click', () => {
    const baseUrl = window.location.href.split('#')[0];
    const link = `${baseUrl}#obituary-${currentObituaryId}`;
    copyToClipboard(link, '부고장 링크가 복사되었습니다.');
});

// ==========================================
// 부고장 상세 화면 (Firebase에서 불러오기)
// ==========================================
function formatDate(dateStr, timeStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return `${year}년 ${month}월 ${day}일 ${timeStr || ''}`;
}

async function renderDetailView(id) {
    const errorEl = document.getElementById('detail-error');
    const contentEl = document.getElementById('detail-content');
    
    let ob = obituaries.find(item => item.id === id);
    
    // 로컬 배열에 없으면 Firebase 서버에서 즉시 조회 (링크로 바로 접속한 조문객용)
    if (!ob) {
        try {
            const snapshot = await get(child(ref(db), `obituaries/${id}`));
            if (snapshot.exists()) {
                ob = snapshot.val();
            }
        } catch (e) {
            console.error('데이터를 불러오지 못했습니다.', e);
        }
    }
    
    if (!ob) {
        errorEl.classList.remove('hidden');
        contentEl.classList.add('hidden');
        return;
    }
    
    errorEl.classList.add('hidden');
    contentEl.classList.remove('hidden');
    
    document.getElementById('dt-name').textContent = ob.name;
    document.getElementById('dt-expression').textContent = ob.expression;
    document.getElementById('dt-room').textContent = ob.room;
    
    // 가족 정보
    const familyEl = document.getElementById('dt-family');
    familyEl.innerHTML = '';
    if (ob.family) {
        ob.family.forEach(f => {
            if (f.relation && f.names) {
                const row = document.createElement('div');
                row.className = 'family-row';
                row.innerHTML = `<div class="family-rel">${f.relation}</div><div class="family-names">${f.names}</div>`;
                familyEl.appendChild(row);
            }
        });
    }
    
    // 일정
    document.getElementById('dt-casket').textContent = formatDate(ob.casketDate, ob.casketTime);
    document.getElementById('dt-funeral').textContent = formatDate(ob.funeralDate, ob.funeralTime);
    
    // 주소
    const fullAddress = `${ob.addressBase} ${ob.room}`;
    document.getElementById('dt-address').textContent = fullAddress;
    
    // 임베드 지도 업데이트
    let mapQuery = ob.addressBase;
    if (mapQuery.includes('경북대병원 장례식장') || mapQuery.includes('경북대학교병원 장례식장')) {
        mapQuery = '경북대학교병원 장례식장';
    }
    const iframeUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=m&z=16&hl=ko&output=embed`;
    document.getElementById('dt-map-iframe').src = iframeUrl;
    
    // 길찾기 버튼 연동
    const mapBtn = document.getElementById('btn-map');
    mapBtn.onclick = () => {
        const query = encodeURIComponent(fullAddress);
        window.open(`https://m.map.naver.com/search2/search.naver?query=${query}`, '_blank');
    };
    
    // 계좌 정보
    const accountListEl = document.getElementById('dt-account-list');
    accountListEl.innerHTML = '';
    if (ob.accounts) {
        ob.accounts.forEach((acc) => {
            if (acc.name && acc.bank && acc.number) {
                const li = document.createElement('li');
                li.textContent = acc.name;
                li.addEventListener('click', () => openAccountModal(acc));
                accountListEl.appendChild(li);
            }
        });
    }
}

// ==========================================
// 계좌 모달 & 복사 기능
// ==========================================
const modalAccount = document.getElementById('modal-account');
let currentAccountNumber = '';

function openAccountModal(acc) {
    document.getElementById('md-name').textContent = acc.name;
    document.getElementById('md-bank').textContent = acc.bank;
    document.getElementById('md-number').textContent = acc.number;
    currentAccountNumber = acc.number;
    modalAccount.classList.remove('hidden');
}

document.getElementById('btn-close-modal').addEventListener('click', () => {
    modalAccount.classList.add('hidden');
});

document.getElementById('btn-copy-account').addEventListener('click', () => {
    copyToClipboard(currentAccountNumber, '계좌번호가 복사되었습니다.');
    modalAccount.classList.add('hidden');
});

modalAccount.addEventListener('click', (e) => {
    if (e.target === modalAccount) {
        modalAccount.classList.add('hidden');
    }
});

// ==========================================
// 유틸리티
// ==========================================
function copyToClipboard(text, successMessage) {
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => {
            showToast(successMessage);
        }).catch(() => {
            fallbackCopyTextToClipboard(text, successMessage);
        });
    } else {
        fallbackCopyTextToClipboard(text, successMessage);
    }
}

function fallbackCopyTextToClipboard(text, successMessage) {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-999999px";
    textArea.style.top = "-999999px";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
        const successful = document.execCommand('copy');
        if (successful) showToast(successMessage);
    } catch (err) {
        console.error('Fallback: Oops, unable to copy', err);
    }
    document.body.removeChild(textArea);
}

function showToast(message) {
    toastMessage.textContent = message;
    toastMessage.classList.remove('hidden');
    setTimeout(() => {
        toastMessage.classList.add('hidden');
    }, 3000);
}
