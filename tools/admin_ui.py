from html import escape

def heading(title, intro=''):
    return f'<div class="page-head"><h1>{escape(title)}</h1>{f"<p>{intro}</p>" if intro else ""}</div>'


def card(title, body, ident='', note=''):
    return (f'<section class="card"{f" id=\"{ident}\"" if ident else ""}><div class="card-head"><h2>{escape(title)}</h2>'
            f'{f"<p>{note}</p>" if note else ""}</div>{body}</section>')


def form(action, token, label, extra='', style='primary', confirm=None, disabled_reason=None):
    attrs = ''
    if confirm:
        title, message, action_label, danger = confirm
        attrs = (f' data-confirm-title="{escape(title)}" data-confirm="{escape(message)}" data-confirm-action="{escape(action_label)}"'
                 f'{" data-danger" if danger else ""}')
    disabled = f' disabled aria-describedby="why-{escape(action.replace("/", "-"))}"' if disabled_reason else ''
    why = f'<p class="why" id="why-{escape(action.replace("/", "-"))}">{escape(disabled_reason)}</p>' if disabled_reason else ''
    return (f'<form method="post" action="/admin/{action}"{attrs}><input type="hidden" name="token" value="{escape(token)}">'
            f'{extra}<button class="btn btn-{style}"{disabled}>{escape(label)}</button>{why}</form>')


def actions(*parts):
    return '<div class="actions">' + ''.join(parts) + '</div>'


def table(headers, rows, caption=''):
    head = ''.join(f'<th scope="col">{escape(h)}</th>' for h in headers)
    body = ''.join('<tr>' + ''.join(f'<td>{cell}</td>' for cell in r) + '</tr>' for r in rows)
    cap = f'<caption class="visually-hidden">{escape(caption)}</caption>' if caption else ''
    return f'<div class="table-wrap" tabindex="0" role="region" aria-label="{escape(caption or headers[0])}"><table>{cap}<thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'


def status_tag(label, kind='neutral'):
    return f'<span class="tag {kind}">{escape(label)}</span>'


def message(text, kind='info'):
    return f'<p class="message {kind}" role="status">{text}</p>'


def output(ident, text, label='Output'):
    return (f'<div class="output"><div class="output-head"><strong>{escape(label)}</strong>'
            f'<button class="btn btn-secondary" type="button" data-copy="{ident}">Copy output</button></div>'
            f'<pre id="{ident}" class="log" tabindex="0">{escape(text)}</pre></div>')


def field(label, control, note=''):
    return f'<label class="field"><span class="field-label">{escape(label)}</span>{control}{f"<span class=\"note\">{escape(note)}</span>" if note else ""}</label>'


def number(name, lo, hi, value, step=1):
    return f'<input type="number" name="{name}" min="{lo}" max="{hi}" step="{step}" value="{escape(str(value))}" required>'


def check(name, label, on):
    return f'<label class="check"><input type="checkbox" name="{name}" value="1"{" checked" if on else ""}> {escape(label)}</label>'


def security_fields():
    return ('<div class="fields two">' + field('Your password', '<input name="password" type="password" autocomplete="current-password" required>')
            + field('Your authenticator or recovery code', '<input name="code" autocomplete="one-time-code" required maxlength="14">') + '</div>')
