import React, { useState, useEffect, useRef, useCallback } from "react";
import { RAW_SLOTS } from "../shared/slotDefs.js";
import {
  isWalletAvailable,
  connectWallet,
  disconnectWallet,
  getSolBalance,
  signAuthMessage,
  sendClaimPayment,
  ADMIN_WALLET,
  RESALE_MULTIPLIER,
  NETWORK,
} from "./solana.js";

function fmtSol(n) {
  if (n === undefined || n === null) return "0";
  const s = n.toFixed(n < 0.01 ? 6 : 4);
  return s.replace(/\.?0+$/, "") || "0";
}
function shortAddr(a) {
  if (!a) return "";
  return a.length > 10 ? `${a.slice(0, 4)}...${a.slice(-4)}` : a;
}
function isImageContent(content) {
  return typeof content === "string" && content.startsWith("data:image");
}

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

/* ---------------------------------------------------------
   Slot component
--------------------------------------------------------- */
function Slot({ def, state, wallet, onBuy, onSubmitImage, className = "", box = false }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [imgErr, setImgErr] = useState("");
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    function onDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setEditing(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const isOwnedByMe = wallet && state.owner === wallet;
  const priceLabel = state.owner ? state.price * RESALE_MULTIPLIER : state.price;
  const showingImage = box && isImageContent(state.content);
  const pending = state.pendingStatus === "pending";

  async function handleFilePick(e) {
    setImgErr("");
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImgErr("Please choose an image file");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImgErr(`Image too large — keep it under ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}MB`);
      return;
    }
    try {
      setBusy(true);
      const dataUrl = await readFileAsDataUrl(file);
      await onSubmitImage(def.id, dataUrl);
      setEditing(false);
      setOpen(false);
    } catch (err) {
      setImgErr(err.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span
      ref={wrapRef}
      className={`slot ${box ? "slot-box" : ""} ${open ? "slot-open" : ""} ${className}`}
      style={{
        position: "relative",
        display: box ? "flex" : "inline-block",
        cursor: "pointer",
        backgroundImage: showingImage ? `url(${state.content})` : undefined,
        backgroundSize: showingImage ? "cover" : undefined,
        backgroundPosition: showingImage ? "center" : undefined,
      }}
      onClick={(e) => {
        e.stopPropagation();
        setOpen((o) => !o);
      }}
    >
      {!showingImage && (
        <span
          className="slot-inner"
          style={{
            outline: open ? "1px dashed #6de3a3" : "1px dashed transparent",
            outlineOffset: "4px",
            transition: "outline-color .12s ease",
          }}
        >
          {state.content}
        </span>
      )}
      {box && pending && isOwnedByMe && <span className="pending-badge">PENDING REVIEW</span>}
      {open && (
        <span
          className="slot-panel"
          onClick={(e) => e.stopPropagation()}
          style={{ position: "absolute", top: "calc(100% + 10px)", left: 0, zIndex: 50 }}
        >
          <div className="panel-card">
            <div className="panel-row">
              <span className="panel-label">SLOT</span>
              <span className="panel-val mono">{def.id}</span>
            </div>
            <div className="panel-row">
              <span className="panel-label">OWNER</span>
              <span className="panel-val mono">
                {state.owner ? (isOwnedByMe ? "YOU" : shortAddr(state.owner)) : "Unclaimed"}
              </span>
            </div>
            <div className="panel-row">
              <span className="panel-label">PRICE</span>
              <span className="panel-val mono accent">{fmtSol(priceLabel)} SOL</span>
            </div>
            <div className="panel-row">
              <span className="panel-label">TAKES</span>
              <span className="panel-val mono">{state.takes}</span>
            </div>
            {box && isOwnedByMe && (
              <div className="panel-row">
                <span className="panel-label">IMAGE STATUS</span>
                <span className="panel-val mono">
                  {pending ? "Pending review" : showingImage ? "Live" : "Not set"}
                </span>
              </div>
            )}
            {state.owner && !isOwnedByMe && (
              <div className="panel-split">
                2x last price · 50% treasury / 30% dev / 10% marketing / 10% owner — paid on-chain, instantly
              </div>
            )}

            {isOwnedByMe && box && !editing && (
              <button className="panel-btn ghost" onClick={() => setEditing(true)}>
                {showingImage || pending ? "Replace image" : "Upload image"}
              </button>
            )}
            {isOwnedByMe && box && editing && (
              <>
                <input type="file" accept="image/*" className="panel-file" onChange={handleFilePick} disabled={busy} />
                {busy && <div className="panel-note">Signing &amp; uploading…</div>}
                {imgErr && <div className="panel-err">{imgErr}</div>}
                <div className="panel-note">
                  Images go to moderation before they go live — you'll sign a message to prove
                  you own this slot, no SOL required for this step.
                </div>
              </>
            )}

            {!isOwnedByMe && (
              <button
                className="panel-btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onBuy(def.id);
                    setOpen(false);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Confirm in wallet…" : state.owner ? "Take this" : "Claim"}
              </button>
            )}
          </div>
        </span>
      )}
    </span>
  );
}

/* ---------------------------------------------------------
   App
--------------------------------------------------------- */
export default function App() {
  const [slots, setSlots] = useState(null);
  const [pendingMeta, setPendingMeta] = useState({});
  const [wallet, setWallet] = useState(null);
  const [balance, setBalance] = useState(null);
  const [toast, setToast] = useState(null);
  const [ready, setReady] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminItems, setAdminItems] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);

  const isAdmin = !!wallet && !!ADMIN_WALLET && wallet === ADMIN_WALLET;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  async function loadState() {
    try {
      const res = await fetch("/api/slots");
      const data = await res.json();
      if (data.slots) setSlots(data.slots);
      if (data.pending) setPendingMeta(data.pending);
    } catch (e) {
      // keep whatever we already have — don't wipe the UI on a transient fetch error
    }
  }

  useEffect(() => {
    loadState().then(() => setReady(true));
    const t = setInterval(loadState, 8000);
    return () => clearInterval(t);
  }, []);

  async function refreshBalance(pubkey) {
    try {
      const b = await getSolBalance(pubkey);
      setBalance(b);
    } catch (e) {
      setBalance(null);
    }
  }

  async function handleConnect() {
    if (!isWalletAvailable()) {
      showToast("No Solana wallet found — install Phantom to continue");
      window.open("https://phantom.app/", "_blank");
      return;
    }
    try {
      const pubkey = await connectWallet();
      setWallet(pubkey);
      refreshBalance(pubkey);
    } catch (e) {
      showToast("Wallet connection was cancelled or failed");
    }
  }

  async function handleDisconnect() {
    await disconnectWallet();
    setWallet(null);
    setBalance(null);
    setAdminOpen(false);
  }

  async function handleBuy(slotId) {
    if (!wallet) {
      showToast("Connect a wallet first");
      throw new Error("no wallet");
    }
    const s = slots[slotId];
    if (!s) return;
    if (s.owner === wallet) return;

    // Step 1: send the actual payment. Anything that fails here means
    // nothing was charged — safe to just tell the user that plainly.
    let signature;
    try {
      signature = await sendClaimPayment({
        walletPubkeyStr: wallet,
        slotId,
        priceSol: s.price,
        prevOwnerPubkeyStr: s.owner,
      });
    } catch (e) {
      if (e && e.message && e.message.toLowerCase().includes("user rejected")) {
        showToast("Cancelled in wallet");
      } else {
        showToast("Transaction failed — nothing was charged");
      }
      throw e;
    }

    // Step 2: the payment already happened on-chain at this point. If
    // anything below fails, the money moved but we couldn't apply
    // ownership — that's a very different (and worse) situation than
    // "nothing was charged," so it gets its own honest message with the
    // transaction signature for support/recovery.
    try {
      const res = await fetch("/api/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slotId, walletPubkeyStr: wallet, signature }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          `Paid, but couldn't confirm it (${data.reason || data.error || "verification failed"}). ` +
            `Your funds moved — save this tx: ${signature.slice(0, 12)}…`
        );
        throw new Error(data.error || "verification failed");
      }
      showToast(s.owner ? "Taken — paid on-chain" : "Claimed — paid on-chain");
      await loadState();
      refreshBalance(wallet);
    } catch (e) {
      throw e;
    }
  }

  async function handleSubmitImage(slotId, dataUrl) {
    if (!wallet) {
      showToast("Connect a wallet first");
      throw new Error("no wallet");
    }
    const message = `submit-image:${slotId}:${wallet}:${Date.now()}`;
    const signature = await signAuthMessage(message);
    const res = await fetch("/api/submit-image", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slotId, walletPubkeyStr: wallet, signature, message, imageDataUrl: dataUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Submission failed");
      throw new Error(data.error || "Submission failed");
    }
    showToast("Submitted — waiting on admin review");
    await loadState();
  }

  async function openAdmin() {
    if (!isAdmin) {
      showToast("This wallet isn't the configured admin wallet");
      return;
    }
    setAdminLoading(true);
    try {
      const message = `moderation-queue:${wallet}:${Date.now()}`;
      const signature = await signAuthMessage(message);
      const res = await fetch("/api/get-pending", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ walletPubkeyStr: wallet, signature, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not load queue");
        return;
      }
      setAdminItems(data.items || []);
      setAdminOpen(true);
    } catch (e) {
      showToast("Could not load moderation queue");
    } finally {
      setAdminLoading(false);
    }
  }

  async function handleModerate(slotId, action) {
    try {
      const message = `moderate:${slotId}:${action}:${wallet}:${Date.now()}`;
      const signature = await signAuthMessage(message);
      const res = await fetch("/api/moderate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slotId, action, walletPubkeyStr: wallet, signature, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Moderation action failed");
        return;
      }
      showToast(action === "approve" ? "Approved — now live" : "Rejected");
      setAdminItems((items) => items.filter((i) => i.slotId !== slotId));
      await loadState();
    } catch (e) {
      showToast("Moderation action failed");
    }
  }

  if (!ready || !slots) {
    return (
      <div className="loading-screen">
        <div className="loading-text">connecting to {NETWORK}…</div>
        <style>{baseCss}</style>
      </div>
    );
  }

  const takenCount = Object.values(slots).filter((s) => s.owner).length;
  const totalFlips = Object.values(slots).reduce((a, s) => a + (s.takes || 0), 0);
  const bySection = (name) => RAW_SLOTS.filter((s) => s.section === name);

  const S = (def, opts = {}) => (
    <Slot
      key={def.id}
      def={def}
      state={slots[def.id]}
      wallet={wallet}
      onBuy={handleBuy}
      onSubmitImage={handleSubmitImage}
      {...opts}
    />
  );

  return (
    <div className="page">
      <style>{baseCss}</style>
      {toast && <div className="toast">{toast}</div>}

      <div className="topbar">
        <div className="topbar-left">
          <span className="dot" /> {S(RAW_SLOTS.find((s) => s.id === "top.brand"))}
        </div>
        <div className="topbar-right">
          {S(RAW_SLOTS.find((s) => s.id === "top.docs"))}
          {S(RAW_SLOTS.find((s) => s.id === "top.x"))}
          {isAdmin && (
            <span className="withdraw-link" onClick={openAdmin}>
              {adminLoading ? "LOADING…" : "MODERATION"}
            </span>
          )}
          {wallet ? (
            <span className="withdraw-link" onClick={handleDisconnect} title={wallet}>
              {shortAddr(wallet)} · {balance === null ? "…" : `${fmtSol(balance)} SOL`}
            </span>
          ) : (
            <span className="withdraw-link" onClick={handleConnect}>
              CONNECT WALLET
            </span>
          )}
        </div>
      </div>

      {adminOpen && isAdmin && (
        <div className="withdraw-panel admin-panel">
          <div className="admin-title">Moderation queue</div>
          <div className="admin-note">
            Gated to the configured admin wallet — this request was signed by {shortAddr(wallet)} and
            verified server-side before the queue was returned.
          </div>
          {adminItems.length === 0 && <div className="admin-empty">Nothing waiting on review.</div>}
          {adminItems.map((item) => (
            <div className="admin-item" key={item.slotId}>
              <img className="admin-thumb" src={item.image} alt="" />
              <div className="admin-item-body">
                <div className="panel-row">
                  <span className="panel-label">SLOT</span>
                  <span className="panel-val mono">{item.slotId}</span>
                </div>
                <div className="panel-row">
                  <span className="panel-label">SUBMITTED BY</span>
                  <span className="panel-val mono">{shortAddr(item.submittedBy)}</span>
                </div>
                <div className="admin-actions">
                  <button className="panel-btn" onClick={() => handleModerate(item.slotId, "approve")}>
                    Approve
                  </button>
                  <button className="panel-btn ghost" onClick={() => handleModerate(item.slotId, "reject")}>
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="announce">
        <span className="dim-sm">{S(RAW_SLOTS.find((s) => s.id === "ann.left"))}</span>
        <span>{S(RAW_SLOTS.find((s) => s.id === "ann.mid"))}</span>
        <span className="dim-sm">{S(RAW_SLOTS.find((s) => s.id === "ann.right"))}</span>
      </div>

      <div className="nav">
        <div className="nav-left">
          <span className="swatch" />
          {S(RAW_SLOTS.find((s) => s.id === "nav.wordmark"), { className: "wordmark" })}
          <span className="nav-links">
            {bySection("nav")
              .filter((s) => s.id.startsWith("nav.link"))
              .map((s) => S(s))}
          </span>
        </div>
        <div className="nav-right">{S(RAW_SLOTS.find((s) => s.id === "nav.btn1"), { className: "btn-outline" })}</div>
      </div>

      <div className="hero">
        <div className="hero-left">
          <h1 className="hero-h1">{S(RAW_SLOTS.find((s) => s.id === "hero.h1"))}</h1>
          <p className="hero-sub">{S(RAW_SLOTS.find((s) => s.id === "hero.sub"))}</p>
          <div className="hero-ctas">
            <span className="btn-solid">{S(RAW_SLOTS.find((s) => s.id === "hero.cta"))}</span>
            <span className="link-plain">{S(RAW_SLOTS.find((s) => s.id === "hero.cta2"))}</span>
          </div>
          <div className="owner-tag">{S(RAW_SLOTS.find((s) => s.id === "hero.owner"))}</div>
        </div>
        <div className="hero-right">
          {S(RAW_SLOTS.find((s) => s.id === "hero.image"), { box: true, className: "hero-image-box" })}
        </div>
      </div>

      <div className="logos-strip">
        <div className="logos-label">EVERY LOGO BELOW IS FOR SALE</div>
        <div className="logos-row">{bySection("logos").map((s) => S(s, { box: true, className: "logo-box-slot" }))}</div>
      </div>

      <div className="features">
        {[1, 2, 3].map((n) => (
          <div className="feature-card" key={n}>
            <span className="swatch" />
            <h3>{S(RAW_SLOTS.find((s) => s.id === `feat${n}.h`))}</h3>
            <p>{S(RAW_SLOTS.find((s) => s.id === `feat${n}.p`))}</p>
          </div>
        ))}
      </div>

      <div className="split">
        <div className="split-text">
          <div className="eyebrow">{S(RAW_SLOTS.find((s) => s.id === "buy1.eyebrow"))}</div>
          <h2>{S(RAW_SLOTS.find((s) => s.id === "buy1.h"))}</h2>
          <p>{S(RAW_SLOTS.find((s) => s.id === "buy1.p"))}</p>
          <ul>
            <li>{S(RAW_SLOTS.find((s) => s.id === "buy1.b1"))}</li>
            <li>{S(RAW_SLOTS.find((s) => s.id === "buy1.b2"))}</li>
            <li>{S(RAW_SLOTS.find((s) => s.id === "buy1.b3"))}</li>
          </ul>
          <div className="link-underline">{S(RAW_SLOTS.find((s) => s.id === "buy1.btn"))}</div>
        </div>
        {S(RAW_SLOTS.find((s) => s.id === "buy1.image"), { box: true, className: "split-image-box" })}
      </div>

      <div className="split reverse">
        {S(RAW_SLOTS.find((s) => s.id === "buy2.image"), { box: true, className: "split-image-box" })}
        <div className="split-text">
          <div className="eyebrow">{S(RAW_SLOTS.find((s) => s.id === "buy2.eyebrow"))}</div>
          <h2>{S(RAW_SLOTS.find((s) => s.id === "buy2.h"))}</h2>
          <p>{S(RAW_SLOTS.find((s) => s.id === "buy2.p"))}</p>
          <ul>
            <li>{S(RAW_SLOTS.find((s) => s.id === "buy2.b1"))}</li>
            <li>{S(RAW_SLOTS.find((s) => s.id === "buy2.b2"))}</li>
            <li>{S(RAW_SLOTS.find((s) => s.id === "buy2.b3"))}</li>
          </ul>
          <div className="link-underline">{S(RAW_SLOTS.find((s) => s.id === "buy2.btn"))}</div>
        </div>
      </div>

      <div className="stats">
        {bySection("stats").map((s) => (
          <div className="stat" key={s.id}>
            <div className="stat-num">
              {s.id === "stat.count" ? (
                <Slot def={s} state={{ ...slots[s.id], content: String(RAW_SLOTS.length) }} wallet={wallet} onBuy={handleBuy} onSubmitImage={handleSubmitImage} />
              ) : s.id === "stat.taken" ? (
                <Slot def={s} state={{ ...slots[s.id], content: String(takenCount) }} wallet={wallet} onBuy={handleBuy} onSubmitImage={handleSubmitImage} />
              ) : (
                S(s)
              )}
            </div>
            <div className="stat-label">{s.statLabel}</div>
          </div>
        ))}
      </div>

      <div className="quotes-wrap">
        <div className="section-title">Quotes from people who don't exist yet</div>
        <div className="quotes-grid">
          {[1, 2, 3, 4].map((n) => (
            <div className="quote-card" key={n}>
              <p>{S(RAW_SLOTS.find((s) => s.id === `q${n}.h`))}</p>
              <div className="quote-name-row">
                <span className="avatar" />
                <span className="quote-name">{S(RAW_SLOTS.find((s) => s.id === `q${n}.n`))}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="tiers-wrap">
        <div className="section-title">This section is about our fake product, not this page's real market</div>
        <div className="tiers-grid">
          {[1, 2, 3].map((n) => (
            <div className={`tier-card ${n === 2 ? "tier-mid" : ""}`} key={n}>
              <div className="tier-name">{S(RAW_SLOTS.find((s) => s.id === `tier${n}.name`))}</div>
              <div className="tier-h">{S(RAW_SLOTS.find((s) => s.id === `tier${n}.h`))}</div>
              <div className={n === 2 ? "btn-solid full" : "btn-outline full"}>
                {S(RAW_SLOTS.find((s) => s.id === `tier${n}.btn`))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="faq-wrap">
        {bySection("faq").map((s) => (
          <div className="faq-item" key={s.id}>
            <div className="faq-q">{s.faqTitle}</div>
            <p className="faq-a">{S(s)}</p>
          </div>
        ))}
      </div>

      <div className="closing">
        <h2>{S(RAW_SLOTS.find((s) => s.id === "close.h"))}</h2>
        <p>{S(RAW_SLOTS.find((s) => s.id === "close.p"))}</p>
        <div className="btn-solid center">{S(RAW_SLOTS.find((s) => s.id === "close.btn"))}</div>
      </div>

      <div className="footer">
        <div>{S(RAW_SLOTS.find((s) => s.id === "foot.tag"))}</div>
        <div className="footer-links">
          {S(RAW_SLOTS.find((s) => s.id === "foot.link1"))}
          {S(RAW_SLOTS.find((s) => s.id === "foot.link2"))}
          {S(RAW_SLOTS.find((s) => s.id === "foot.link3"))}
        </div>
      </div>
      <div className="footer-bottom">
        <span>NOT A WEBSITE · SOLANA {NETWORK.toUpperCase()}</span>
        <span className="live-tag">
          <span className="pulse" /> LIVE · {totalFlips} flips so far
        </span>
      </div>
    </div>
  );
}

const baseCss = `

  * { box-sizing: border-box; }
  .page {
    background:#0a0a0a; color:#e9e7e0; font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;
    font-size:14px; line-height:1.55; min-height:100%;
  }
  .loading-screen{background:#0a0a0a;color:#6b6b66;height:400px;display:flex;align-items:center;justify-content:center;font-family:monospace;}
  .mono{font-family:'SF Mono',ui-monospace,'JetBrains Mono',monospace;}
  .accent{color:#6de3a3;}
  .dim{color:#6b6b66;}
  .dim-sm{color:#6b6b66;font-size:11px;letter-spacing:.04em;}
  .dot{width:6px;height:6px;background:#9945FF;border-radius:1px;display:inline-block;margin-right:6px;}
  .swatch{width:22px;height:22px;background:#e9e7e0;display:inline-block;border-radius:3px;flex-shrink:0;}

  .slot{ }
  .slot-inner{border-radius:2px;}
  .slot:hover .slot-inner{ outline:1px dashed #444 !important; outline-offset:4px; }
  .slot-open .slot-inner{ outline:1px dashed #6de3a3 !important; }

  .slot-box{
    background:#151513;border:1px solid #232320;border-radius:6px;
    align-items:center;justify-content:center;color:#4a4a45;font-size:11px;letter-spacing:.06em;
    background-image:repeating-linear-gradient(45deg,#1a1a17 0,#1a1a17 1px,transparent 1px,transparent 10px);
    text-align:center;padding:12px;
  }
  .slot-box.slot-open{ outline:1px dashed #6de3a3; outline-offset:-1px; }
  .slot-box:hover{ outline:1px dashed #444; outline-offset:-1px; }
  .slot-box .slot-inner{ outline:none !important; }
  .hero-image-box{ width:100%; height:280px; }
  .split-image-box{ width:100%; height:220px; }
  .logo-box-slot{ height:56px; background:#1a1a17; color:#5c5c56; font-weight:600; }

  .panel-card{
    background:#141412;border:1px solid #2c2c28;border-radius:6px;padding:14px 16px;width:250px;
    box-shadow:0 10px 30px rgba(0,0,0,.5); font-size:12px;
  }
  .panel-split{font-size:10px;color:#6b6b62;line-height:1.5;margin-top:8px;padding-top:8px;border-top:1px solid #232320;}
  .panel-row{display:flex;justify-content:space-between;padding:4px 0;color:#8a8a82;letter-spacing:.02em;}
  .panel-label{font-size:10px;letter-spacing:.08em;color:#5c5c56;}
  .panel-val{color:#e9e7e0;}
  .panel-btn{
    margin-top:10px;width:100%;background:#e9e7e0;color:#0a0a0a;border:none;border-radius:4px;
    padding:9px 0;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;
  }
  .panel-btn:hover{background:#fff;}
  .panel-btn.ghost{background:transparent;border:1px solid #3a3a35;color:#e9e7e0;}
  .panel-edit{
    width:100%;margin-top:8px;background:#0a0a0a;color:#e9e7e0;border:1px solid #3a3a35;border-radius:4px;
    padding:6px 8px;font-family:inherit;font-size:12px;resize:vertical;
  }
  .panel-file{
    width:100%;margin-top:8px;font-size:11px;color:#9a9a92;
  }
  .panel-err{margin-top:6px;color:#e07a5f;font-size:11px;}
  .panel-note{margin-top:8px;font-size:10px;color:#6b6b62;line-height:1.5;}
  .pending-badge{
    position:absolute;top:8px;right:8px;background:#0a0a0a;border:1px solid #6de3a3;color:#6de3a3;
    font-size:9px;letter-spacing:.06em;padding:3px 7px;border-radius:3px;font-family:'SF Mono',ui-monospace,monospace;
  }
  .admin-panel{ max-width:520px; }
  .admin-title{font-weight:700;font-size:13px;margin-bottom:8px;}
  .admin-note{font-size:11px;color:#8a8a82;line-height:1.6;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid #232320;}
  .admin-empty{color:#5c5c56;font-size:12px;}
  .admin-item{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid #1c1c19;}
  .admin-item:last-child{border-bottom:none;}
  .admin-thumb{width:80px;height:60px;object-fit:cover;border-radius:4px;background:#0a0a0a;flex-shrink:0;}
  .admin-item-body{flex:1;}
  .admin-actions{display:flex;gap:8px;margin-top:8px;}
  .admin-actions .panel-btn{margin-top:0;}

  .toast{
    position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#e9e7e0;color:#0a0a0a;
    padding:9px 18px;border-radius:20px;font-size:12px;font-weight:600;z-index:200;box-shadow:0 6px 20px rgba(0,0,0,.4);
  }

  .topbar{display:flex;justify-content:space-between;align-items:center;padding:10px 24px;font-size:11px;letter-spacing:.06em;border-bottom:1px solid #1c1c19;}
  .topbar-left,.topbar-right{display:flex;align-items:center;gap:18px;}
  .withdraw-link{cursor:pointer;color:#e9e7e0;}
  .withdraw-link.dim{color:#4a4a45;cursor:default;}
  .withdraw-panel{margin:0 24px;padding:14px 16px;background:#141412;border:1px solid #2c2c28;border-radius:6px;max-width:340px;font-size:12px;}
  .withdraw-panel .panel-btn{margin-top:10px;}

  .announce{display:flex;justify-content:space-between;padding:8px 24px;background:#141412;font-size:11px;letter-spacing:.03em;border-bottom:1px solid #1c1c19;}

  .nav{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid #1c1c19;flex-wrap:wrap;gap:10px;}
  .nav-left{display:flex;align-items:center;gap:22px;flex-wrap:wrap;}
  .wordmark{font-weight:700;}
  .nav-links{display:flex;gap:18px;color:#9a9a92;font-size:13px;flex-wrap:wrap;}
  .nav-right{display:flex;align-items:center;gap:10px;}
  .btn-outline{border:1px solid #3a3a35;padding:8px 14px;border-radius:4px;font-size:12px;}
  .btn-solid{background:#e9e7e0;color:#0a0a0a;padding:8px 16px;border-radius:4px;font-size:12px;font-weight:600;cursor:pointer;}
  .btn-solid.full{width:100%;text-align:center;display:block;}
  .btn-solid.center{display:inline-block;}
  .btn-outline.full{width:100%;text-align:center;display:block;}
  .link-plain{color:#c9c7c0;font-size:13px;}
  .link-underline{text-decoration:underline;font-size:13px;color:#e9e7e0;}

  .hero{display:grid;grid-template-columns:1fr 1fr;gap:40px;padding:60px 24px;align-items:start;}
  .hero-h1{font-size:38px;font-weight:800;line-height:1.15;margin:0 0 18px;letter-spacing:-.01em;}
  .hero-sub{color:#9a9a92;max-width:420px;margin:0 0 24px;}
  .hero-ctas{display:flex;align-items:center;gap:16px;margin-bottom:16px;}
  .owner-tag{font-size:11px;letter-spacing:.04em;color:#5c5c56;}

  .logos-strip{padding:36px 24px;background:#111110;border-top:1px solid #1c1c19;border-bottom:1px solid #1c1c19;}
  .logos-label{text-align:center;color:#5c5c56;font-size:11px;letter-spacing:.06em;margin-bottom:20px;}
  .logos-row{display:grid;grid-template-columns:repeat(6,1fr);gap:14px;max-width:900px;margin:0 auto;}

  .features{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:50px 24px;}
  .feature-card{background:#111110;border:1px solid #1e1e1a;border-radius:8px;padding:22px;}
  .feature-card h3{margin:14px 0 8px;font-size:16px;}
  .feature-card p{color:#9a9a92;margin:0;font-size:13px;}

  .split{display:grid;grid-template-columns:1fr 1fr;gap:40px;padding:40px 24px;align-items:center;}
  .split.reverse{direction:rtl;}
  .split.reverse > *{direction:ltr;}
  .split-text .eyebrow{font-size:11px;letter-spacing:.06em;color:#5c5c56;margin-bottom:8px;}
  .split-text h2{font-size:24px;margin:0 0 12px;}
  .split-text p{color:#9a9a92;margin:0 0 14px;max-width:420px;}
  .split-text ul{list-style:none;padding:0;margin:0 0 16px;color:#c9c7c0;font-size:13px;}
  .split-text ul li{padding:5px 0;position:relative;padding-left:14px;}
  .split-text ul li:before{content:"▪";position:absolute;left:0;color:#5c5c56;font-size:10px;}

  .stats{display:grid;grid-template-columns:repeat(4,1fr);text-align:center;padding:50px 24px;background:#111110;border-top:1px solid #1c1c19;border-bottom:1px solid #1c1c19;}
  .stat-num{font-size:40px;font-weight:800;margin-bottom:6px;}
  .stat-label{font-size:10px;letter-spacing:.06em;color:#5c5c56;}

  .section-title{text-align:center;font-weight:700;font-size:17px;max-width:640px;margin:0 auto 30px;}
  .quotes-wrap{padding:60px 24px;}
  .quotes-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;max-width:800px;margin:0 auto;}
  .quote-card{background:#111110;border:1px solid #1e1e1a;border-radius:8px;padding:20px;}
  .quote-card p{color:#9a9a92;font-size:13px;margin:0 0 16px;}
  .quote-name-row{display:flex;align-items:center;gap:10px;}
  .avatar{width:26px;height:26px;border-radius:50%;background:#232320;}
  .quote-name{font-size:11px;font-weight:700;letter-spacing:.03em;}

  .tiers-wrap{padding:20px 24px 60px;}
  .tiers-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;max-width:900px;margin:0 auto;}
  .tier-card{background:#111110;border:1px solid #1e1e1a;border-radius:8px;padding:24px;}
  .tier-mid{background:#141412;border-color:#3a3a35;}
  .tier-name{font-size:12px;color:#9a9a92;margin-bottom:10px;}
  .tier-h{font-size:26px;font-weight:800;margin-bottom:22px;}

  .faq-wrap{max-width:760px;margin:0 auto;padding:50px 24px;}
  .faq-item{border-bottom:1px solid #1c1c19;padding:18px 0;}
  .faq-q{font-weight:700;font-size:15px;margin-bottom:8px;}
  .faq-a{color:#9a9a92;margin:0;font-size:13px;}

  .closing{text-align:center;padding:70px 24px;}
  .closing h2{font-size:30px;margin:0 0 12px;}
  .closing p{color:#9a9a92;max-width:420px;margin:0 auto 24px;}

  .footer{display:flex;justify-content:space-between;padding:20px 24px;border-top:1px solid #1c1c19;color:#5c5c56;font-size:11px;flex-wrap:wrap;gap:10px;}
  .footer-links{display:flex;gap:18px;flex-wrap:wrap;}
  .footer-bottom{display:flex;justify-content:space-between;padding:12px 24px 28px;color:#4a4a45;font-size:10px;letter-spacing:.04em;}
  .live-tag{display:flex;align-items:center;gap:6px;}
  .pulse{width:6px;height:6px;border-radius:50%;background:#6de3a3;display:inline-block;animation:pulse 1.6s infinite;}
  @keyframes pulse{0%,100%{opacity:1;}50%{opacity:.3;}}

  @media (max-width:820px){
    .hero{grid-template-columns:1fr;}
    .features{grid-template-columns:1fr;}
    .split{grid-template-columns:1fr;}
    .split.reverse{direction:ltr;}
    .logos-row{grid-template-columns:repeat(3,1fr);}
    .stats{grid-template-columns:repeat(2,1fr);gap:24px;}
    .quotes-grid{grid-template-columns:1fr;}
    .tiers-grid{grid-template-columns:1fr;}
  }
`;
