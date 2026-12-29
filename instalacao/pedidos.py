#!/usr/bin/env python3
"""Atende os pedidos que o administrador faz na tela do CRM sobre a cópia externa.

O CRM roda num contêiner, sem acesso aos discos do servidor. Ele deixa um arquivo em
/var/lib/nacional-crm/novos, e o systemd chama este programa. Só existem as quatro ações abaixo;
qualquer outra coisa no arquivo é recusada. A resposta vai para a tabela nacional_pedidos.
"""
import json, os, re, shutil, stat, subprocess, sys, time

AQUI = os.path.dirname(os.path.realpath(__file__))
NOVOS = os.environ.get('NACIONAL_PEDIDOS', '/var/lib/nacional-crm') + '/novos'


def anotar(pedido, estado, resposta=None):
    sql = "UPDATE nacional_pedidos SET estado = :'estado', resposta = :'resposta' WHERE id = :'id';\n"
    subprocess.run(['docker', 'compose', 'exec', '-T', 'postgres', 'psql', '-U', 'chatwoot', '-d', 'chatwoot_production', '-q',
                    '-v', f'id={pedido}', '-v', f'estado={estado}', '-v', f'resposta={json.dumps(resposta or {}, ensure_ascii=False)}'],
                   input=sql, text=True, cwd=AQUI, stdout=subprocess.DEVNULL, check=False)


def copia(*args, senha=''):
    r = subprocess.run([f'{AQUI}/copia.sh', *args], input=senha + '\n', text=True, capture_output=True, cwd=AQUI)
    if r.returncode:
        print(r.stderr, file=sys.stderr)
        erros = [l[6:] for l in r.stderr.splitlines() if l.startswith('ERRO: ')]
        raise ValueError(erros[-1] if erros else 'Não consegui configurar a cópia.')
    return r.stdout


def listar():
    atual, *linhas = [l.split('\t') for l in copia('listar').splitlines()]
    onde = atual[1].replace('\\040', ' ')
    discos = [dict(zip(('uuid', 'formato', 'nome', 'tamanho', 'rotulo'), l)) for l in linhas]
    r = {'discos': discos}
    if onde.startswith('UUID='):
        r['disco'] = onde[5:]
    elif onde:
        r.update(pasta=onde.replace('/', '\\'), usuario=atual[2])
    return r


def ler(caminho):
    # O arquivo vem do contêiner: nada de seguir atalhos, e só arquivo comum, pequeno e recente.
    try:
        fd = os.open(caminho, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd) as f:
            s = os.fstat(f.fileno())
            texto = f.read(4096) if stat.S_ISREG(s.st_mode) and time.time() - s.st_mtime < 120 else ''
        p = json.loads(texto)
        return p if isinstance(p, dict) and all(isinstance(v, str) for v in p.values()) and re.fullmatch('[0-9a-f]{32}', p.get('id', '')) else None
    except (OSError, ValueError):
        return None


def atender(p):
    anotar(p['id'], 'fazendo')
    try:
        acao = p.get('acao')
        if acao == 'listar':
            return anotar(p['id'], 'pronto', listar())
        if acao == 'desligar':
            copia('desligar')
        elif acao == 'disco' and re.fullmatch('[0-9A-Za-z-]{1,64}', p.get('uuid', '')):
            copia('disco', p['uuid'])
        elif acao == 'rede' and p.get('pasta'):
            copia('rede', p['pasta'], p.get('usuario', ''), senha=p.get('senha', ''))
        else:
            raise ValueError('Pedido inválido.')
    except ValueError as e:
        return anotar(p['id'], 'erro', {'erro': str(e)})
    # A primeira cópia pode demorar; o destino já está certo, e a tela acompanha.
    anotar(p['id'], 'copiando')
    r = subprocess.run([f'{AQUI}/backup.sh'], cwd=AQUI)
    anotar(p['id'], *(('erro', {'erro': 'O destino foi aceito, mas a cópia falhou.'}) if r.returncode else ('pronto',)))


def principal():
    # A pasta precisa terminar vazia, senão o systemd chama de novo sem parar.
    while nomes := sorted(os.listdir(NOVOS)):
        for nome in nomes:
            caminho = os.path.join(NOVOS, nome)
            p = ler(caminho)
            if os.path.isdir(caminho) and not os.path.islink(caminho):
                shutil.rmtree(caminho)
            else:
                os.unlink(caminho)
            if p:
                atender(p)


if __name__ == '__main__':
    principal()
