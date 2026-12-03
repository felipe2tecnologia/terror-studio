"""The firmware header is the only editable Frost build version."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def build_version(root=ROOT, channel='release', beta_number=1):
    text = (root / 'firmware/version.h').read_text(encoding='utf-8')
    match = re.search(r'^#define FROST_VERSION "(\d+\.\d+\.\d+)"$', text, re.M)
    if not match:
        raise ValueError('firmware/version.h must define FROST_VERSION as X.Y.Z')
    if channel not in ('beta', 'release') or beta_number < 1:
        raise ValueError('Expected beta/release and a positive beta number')
    return match[1] + (f'-beta.{beta_number}' if channel == 'beta' else '')


def staged_header(root=ROOT, channel='release', beta_number=1):
    version = build_version(root, channel, beta_number)
    text = (root / 'firmware/version.h').read_text(encoding='utf-8')
    text = re.sub(r'^#define FROST_VERSION .*$', f'#define FROST_VERSION "{version}"', text, flags=re.M)
    return re.sub(r'^#define FROST_VERSION_DISPLAY .*$',
                  f'#define FROST_VERSION_DISPLAY "{version.upper()}"', text, flags=re.M)
