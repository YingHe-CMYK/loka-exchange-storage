#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:/Applications/ChatGPT.app/Contents/Resources:$PATH"
exec python3 -B - "$@" <<'PY'
from pathlib import Path
import http.client
import os
import signal
import socket
import subprocess
import sys
import time

root = Path.cwd()
desk = root.parent / 'loka-growth'
host = '127.0.0.1'
home, market = 4876, 4897
url = f'http://{host}:{home}/' + ('?rank=valuation' if '--valuation' in sys.argv else '')
children = []

def port_free(port):
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
        except OSError:
            return False
        return True

def read_html(port, path):
    conn = http.client.HTTPConnection(host, port, timeout=1)
    try:
        conn.request('GET', path)
        reply = conn.getresponse()
        if reply.status == 200 and reply.headers.get_content_type() == 'text/html':
            return reply.read(4 * 1024 * 1024)
    except (OSError, http.client.HTTPException):
        pass
    finally:
        conn.close()
    return b''

def expected(port):
    body = read_html(port, '/')
    if port == market:
        return body == (desk / 'desk.html').read_bytes() and b'market.js' in body
    return b'<a href="/slices/">Slice market</a>' in body and b'Buy/sell' in body

def stop(*_):
    raise KeyboardInterrupt

signal.signal(signal.SIGHUP, stop)
signal.signal(signal.SIGTERM, stop)
try:
    if not (desk / 'desk.py').is_file() or not (desk / 'desk.html').is_file():
        sys.exit('缺少本机交易台，请保留相邻的 loka-growth 文件夹。')
    tasks = []
    for port, path, args in [(market, desk, ['desk.py','--port',str(market),'--settlement','local']),
                             (home, root, ['server.py'])]:
        if port_free(port):
            tasks.append((port, path, args))
        elif expected(port):
            print(f'沿用已启动的本机服务 {port}。')
        else:
            sys.exit(f'端口 {port} 已被其他程序或旧版本占用。请先关闭占用该端口的窗口，再重新打开本文件。')
    if any(port == home for port, _, _ in tasks):
        try:
            subprocess.run(['node','-e',"require('node:sqlite')"],check=True,stderr=subprocess.DEVNULL)
        except (OSError, subprocess.CalledProcessError):
            sys.exit('请先安装支持 node:sqlite 的 Node.js。')
    for port, path, args in tasks:
        child = subprocess.Popen([sys.executable,'-B',*args], cwd=path, env=dict(os.environ,PORT=str(port)))
        children.append(child)
        for _ in range(80):
            if child.poll() is not None:
                sys.exit(f'本机服务 {port} 启动失败，请检查窗口中的错误信息。')
            if expected(port):
                break
            time.sleep(.15)
        else:
            sys.exit(f'本机服务 {port} 在等待时间内未就绪。')
    if read_html(home,'/slices/') != (desk / 'public.html').read_bytes():
        sys.exit('切片交易页未接通，请检查两个本机窗口是否都在运行最新版。')
    print(f'交易所首页（仅测试资金）\n{url}\n内部研究与分发\nhttp://{host}:{market}/geo/#write',flush=True)
    subprocess.run(['open',url],check=False)
    if children:
        print('请保留此窗口。按 Control+C 可关闭本次启动的服务。', flush=True)
        while all(proc.poll() is None for proc in children):
            time.sleep(1)
        sys.exit('有本机服务意外停止，请查看上方信息。')
except KeyboardInterrupt:
    print('正在关闭本次启动的服务。')
finally:
    for proc in children:
        if proc.poll() is None:
            proc.terminate()
    for proc in children:
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
PY
