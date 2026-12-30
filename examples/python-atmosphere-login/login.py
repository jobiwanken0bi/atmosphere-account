import secrets
from urllib.parse import urlencode

import jwt  # pip install "pyjwt[crypto]"

LOGIN = "https://login.atmosphereaccount.com"
CLIENT_ID = "https://app.example.com/oauth/client-metadata.json"
RETURN_URI = "https://app.example.com/login/callback"

CLOCK_ALLOWANCE = 30  # Seconds your clock may be behind or ahead of ours

# Keeps the keys for 5 minutes
keys = jwt.PyJWKClient(f"{LOGIN}/oauth/jwks.json", timeout=3)


def start_login(create=False):
    """Keep `state` in an HttpOnly cookie, then redirect to the address.

    With `create`, it opens on making a new account.
    """
    state = secrets.token_urlsafe(24)
    query = {"client_id": CLIENT_ID, "return_uri": RETURN_URI, "state": state}
    if create:
        query["prompt"] = "create"
    return state, f"{LOGIN}/login/select?{urlencode(query)}"


def finish_login(params, state_cookie, first_use):
    """The DID they chose, or None if they changed their mind.

    This isn't a login yet. Start your own OAuth with the DID.
    `first_use(jti, expires_at)` saves the ID until then, and says False if it
    was already there.
    """
    if not state_cookie or params.get("state") != state_cookie:
        raise ValueError("login was not started in this browser")
    if params.get("error") == "access_denied":
        return None

    token = params["selection_token"]
    if jwt.get_unverified_header(token).get("typ") != "atmosphere-login+jwt":
        raise ValueError("unexpected token type")
    claims = jwt.decode(  # Checks the signature, exp, iat, iss and aud
        token,
        keys.get_signing_key_from_jwt(token).key,
        algorithms=["ES256"],
        issuer=LOGIN,
        audience=CLIENT_ID,
        leeway=CLOCK_ALLOWANCE,
        options={"require": ["exp", "iat", "jti", "sub"]},
    )
    if claims["state"] != state_cookie or claims["return_uri"] != RETURN_URI:
        raise ValueError("this answer was for another login")
    if not first_use(claims["jti"], claims["exp"] + CLOCK_ALLOWANCE):
        raise ValueError("this answer was already used")
    return claims["sub"]
