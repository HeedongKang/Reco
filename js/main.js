(function () {
	'use strict';

	var $ = function (id) { return document.getElementById(id); };

	/* 고객사 더 보기 */
	var toggle = $('toggle-clients');
	toggle.addEventListener('click', function () {
		var open = $('more-clients').hidden;
		$('more-clients').hidden = !open;
		toggle.setAttribute('aria-expanded', String(open));
		toggle.textContent = open ? '고객사 접기' : '고객사 더 보기';
	});

	/* 견적 요청서가 보이는 동안에는 모바일 하단 버튼을 숨긴다 */
	if ('IntersectionObserver' in window) {
		new IntersectionObserver(function (entries) {
			$('bottom-bar').classList.toggle('is-away', entries[0].isIntersecting);
		}, { rootMargin: '0px 0px -120px 0px' }).observe($('ask'));
	}

	/* 견적 요청 */
	var form = $('ask-form');
	var send = $('send');
	var agree = $('f-agree');
	var sending = false;
	var tried = false;
	var KEYS = ['kind', 'amount', 'cycle', 'place', 'company', 'phone'];
	var EMPTY = {
		kind: '폐기물 종류를 적어 주세요.',
		amount: '양을 골라 주세요.',
		cycle: '배출 주기를 골라 주세요.',
		place: '사업장 위치를 적어 주세요.',
		company: '회사명과 담당자를 적어 주세요.',
		phone: '연락받을 번호를 적어 주세요.'
	};
	var CONSTRUCTION = /(건설|건축)\s*폐기물|폐\s*콘크리트|폐\s*아스콘/;

	function inputs(key) { return form.querySelectorAll('[data-key="' + key + '"]'); }

	function value(key) {
		var list = inputs(key);
		if (list[0].type !== 'radio') return list[0].value.trim();
		for (var i = 0; i < list.length; i++) if (list[i].checked) return list[i].value;
		return '';
	}

	function problem(key) {
		var v = value(key);
		if (key === 'kind' && CONSTRUCTION.test(v)) return '건설폐기물은 취급하지 않습니다.';
		if (!v || (key === 'phone' && v.replace(/\D/g, '').length < 8)) return tried ? EMPTY[key] : '';
		return '';
	}

	/* 오류를 표시하고, 처음으로 잘못된 칸을 돌려준다 */
	function check() {
		var first = null;
		KEYS.forEach(function (key) {
			var text = problem(key);
			var box = $('e-' + key);
			var input = inputs(key)[0];
			if (box.textContent !== text) box.textContent = text;
			box.hidden = !text;
			if (input.type !== 'radio') input.setAttribute('aria-invalid', String(!!text));
			if (text && !first) first = input;
		});
		return first;
	}

	function refreshButton() {
		send.disabled = sending || !agree.checked;
		send.textContent = sending ? '보내는 중입니다' : '견적 요청 보내기';
	}

	function subject() {
		var cycle = value('cycle') === '정기적으로' ? '정기' : '한 번';
		return '[견적 요청] ' + value('amount') + ', ' + cycle + ' / ' + value('kind') + ' / ' + value('place');
	}

	function mailLink() {
		var lines = [];
		new FormData(form).forEach(function (v, name) {
			if (name.charAt(0) !== '_' && v) lines.push(name + ': ' + v);
		});
		return 'mailto:' + form.dataset.mail + '?subject=' + encodeURIComponent(subject()) + '&body=' + encodeURIComponent(lines.join('\r\n'));
	}

	form.noValidate = true;
	refreshButton();
	agree.addEventListener('change', refreshButton);
	form.addEventListener('input', check);

	form.addEventListener('submit', function (event) {
		event.preventDefault();
		if (sending || !agree.checked) return;

		tried = true;
		var wrong = check();
		if (wrong) { wrong.focus(); return; }

		$('fail').hidden = true;
		sending = true;
		refreshButton();

		/* 접수 서버가 응답하지 않으면 30초 뒤 실패로 안내한다 */
		var limit = new AbortController();
		var timer = setTimeout(function () { limit.abort(); }, 30000);

		fetch(form.action, {
			method: 'POST',
			body: new URLSearchParams(new FormData(form)),
			signal: limit.signal
		}).then(function (res) {
			return res.json().then(function (data) {
				if (!res.ok || String(data.success) !== 'true') throw new Error(data.message || res.status);
			});
		}).then(function () {
			$('done-phone').textContent = value('phone');
			$('done-summary').textContent = [value('kind'), value('amount'), value('cycle'), value('place')].join(' / ');
			form.hidden = true;
			$('done').hidden = false;
			$('done').querySelector('h3').focus();
		}).catch(function (error) {
			console.error('견적 요청 전송 실패:', error);
			$('fail-mail').href = mailLink();
			$('fail').hidden = false;
		}).then(function () {
			clearTimeout(timer);
			sending = false;
			refreshButton();
		});
	});

	/* 회사명, 연락처, 위치는 남기고 폐기물 내용만 비운다 */
	$('again').addEventListener('click', function () {
		tried = false;
		$('f-kind').value = '';
		$('f-memo').value = '';
		['amount', 'cycle'].forEach(function (key) {
			inputs(key).forEach(function (input) { input.checked = false; });
		});
		check();
		$('done').hidden = true;
		form.hidden = false;
		$('f-kind').focus();
	});
})();
