(() => {
    // 467.7pt = 16.5 см (стандартные поля Word 3 / 1.5 см)
    // 487.6pt = 17.2 см (поля шаблона с рамкой 2.5 / 0.75 см)
    const TOC_TAB_STOP = '467.7pt';
    const BASE_FONT = "font-family:'Times New Roman',serif;font-size:14pt;line-height:150%;color:#000000;";

    function escapeHtml(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function applyBaseStyle(el, baseCss) {
        const existing = el.getAttribute('style') || '';
        el.setAttribute('style', existing ? `${baseCss}${existing}` : baseCss);
    }

    function buildWordTocRowHtml(row, title, page) {
        let marginLeft = '0cm';
        if (row.classList.contains('toc-level-4')) {
            marginLeft = '1.5cm';
        } else if (row.classList.contains('toc-level-3')) {
            marginLeft = /^\d+\.\d+\.\d+\./.test(title) ? '1.5cm' : '0.75cm';
        } else if (row.classList.contains('toc-level-2')) {
            marginLeft = '0.25cm';
        }

        return (
            `<p style="margin-top:0cm;margin-right:0cm;margin-bottom:6pt;margin-left:${marginLeft};` +
            `${BASE_FONT}text-indent:0cm;text-align:left;tab-stops:right dotted ${TOC_TAB_STOP};">` +
            `<span style="${BASE_FONT}">` +
            `${escapeHtml(title)}<span style="mso-tab-count:1 dotted">. </span>${escapeHtml(page)}` +
            `</span></p>`
        );
    }

    function applyWordStylesToRest(container) {
        // Убираем служебные невидимые элементы (скрытые canvas и контейнеры MathJax)
        container.querySelectorAll('script, canvas, [id^="hiddenFormula"]').forEach((el) => el.remove());

        // Заголовки глав (ОГЛАВЛЕНИЕ, ВВЕДЕНИЕ, ОСНОВНАЯ ЧАСТЬ...)
        container.querySelectorAll('.chapter-heading').forEach((el) => {
            applyBaseStyle(
                el,
                `${BASE_FONT}font-weight:bold;text-align:center;text-indent:0cm;margin:12pt 0;page-break-after:avoid;`
            );
        });

        // Заголовки разделов и подразделов (1., 2., 2.1., 2.4.1., 3....)
        container.querySelectorAll('.subchapter-heading-0').forEach((el) => {
            applyBaseStyle(
                el,
                `${BASE_FONT}font-weight:bold;text-align:left;text-indent:1.25cm;margin:12pt 0 6pt 0;page-break-after:avoid;`
            );
        });

        // Внутренние span в заголовках (чтобы Word не перекрашивал h1/h2/h3 в синий Calibri)
        container.querySelectorAll('.chapter-title, .chapter-number').forEach((el) => {
            applyBaseStyle(el, `${BASE_FONT}font-weight:bold;`);
        });

        // Обычные абзацы с красной строкой и выравниванием по ширине
        container.querySelectorAll('.mso-normal:not(.no-indent)').forEach((el) => {
            applyBaseStyle(
                el,
                `${BASE_FONT}text-align:justify;text-indent:1.25cm;margin:0 0 6pt 0;`
            );
        });

        // Абзацы без красной строки (расшифровки «где ...»)
        container.querySelectorAll('.mso-normal.no-indent').forEach((el) => {
            applyBaseStyle(
                el,
                `${BASE_FONT}text-align:left;text-indent:0cm;margin:0 0 6pt 0;`
            );
        });

        // Внутренний span текста (без inline-block из styles.css, который мешает Word)
        container.querySelectorAll('.text-content').forEach((el) => {
            applyBaseStyle(el, BASE_FONT);
        });

        // Центрированные подписи таблиц и блоки формул
        container.querySelectorAll('.mso-heading').forEach((el) => {
            applyBaseStyle(el, `${BASE_FONT}text-align:center;text-indent:0cm;margin:6pt 0;`);
        });

        // Маркированные списки
        container.querySelectorAll('ul').forEach((el) => {
            applyBaseStyle(el, `${BASE_FONT}margin:6pt 0 6pt 1.25cm;padding-left:0.5cm;`);
        });
        container.querySelectorAll('li').forEach((el) => {
            applyBaseStyle(el, `${BASE_FONT}margin-bottom:4pt;text-align:justify;`);
        });
    }

    if (window.__wordCopyHandler) {
        document.removeEventListener('copy', window.__wordCopyHandler);
    }

    window.__wordCopyHandler = (e) => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

        const docBody = document.querySelector('.document-body');
        if (!docBody) return;

        const range = selection.getRangeAt(0);
        if (!range.intersectsNode(docBody)) return;

        const container = document.createElement('div');
        container.appendChild(range.cloneContents());

        // 1. Оглавление → нативные абзацы Word с правой табуляцией и точками
        const rows = container.querySelectorAll('.toc-row');
        const replacements = [];
        const plainLines = [];

        rows.forEach((row, idx) => {
            const spans = row.querySelectorAll('span');
            if (spans.length < 3) return;

            const title = spans[0].textContent.trim();
            const page = spans[spans.length - 1].textContent.trim();
            plainLines.push(`${title}\t${page}`);

            const marker = `<!--WORD_TOC_${idx}-->`;
            replacements.push({ marker, html: buildWordTocRowHtml(row, title, page) });
            row.replaceWith(document.createComment(`WORD_TOC_${idx}`));
        });

        // 2. Все остальные элементы документа → чистые Word-стили
        applyWordStylesToRest(container);

        let html = container.innerHTML;
        for (const { marker, html: wordHtml } of replacements) {
            html = html.replace(marker, wordHtml);
        }

        const tocList = document.querySelector('.toc-list');
        const onlyTocSelected = tocList && tocList.contains(range.commonAncestorContainer);
        const plainText = onlyTocSelected ? plainLines.join('\n') : selection.toString();

        e.preventDefault();
        e.clipboardData.setData('text/html', html);
        e.clipboardData.setData('text/plain', plainText);
    };

    document.addEventListener('copy', window.__wordCopyHandler);
    console.log('Full Word copy handler active');
})();