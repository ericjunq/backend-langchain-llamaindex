from typing import Optional


def nome_curto(nome: Optional[str]) -> Optional[str]:
    """'Maria Souza Lima' → 'Maria S.' (mínima exposição: identifica sem expor o nome completo)."""
    if not nome:
        return None
    partes = nome.split()
    return partes[0] if len(partes) == 1 else f'{partes[0]} {partes[1][0]}.'
