.gy-progress div{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.gy-progress button{font-size:12px;color:#48617a;justify-content:flex-start;gap:6px}
.gy-progress i{height:15px;width:15px;border-radius:100%;border:1.5px solid #aabcce;display:grid;place-items:center}
.gy-progress i.done{color:white;background:#08816c;border-color:#08816c}
.gy-editor .gy-launch{margin:0 18px;width:calc(100% - 36px);padding:13px;border-radius:12px;color:white;background:#0074af;font-weight:700}
.gy-editor .gy-launch:disabled{opacity:1;background:#e5edf4;color:#526983}
.gy-editor .gy-launch:enabled:hover{background:#005e91}
.gy-editor [role=alert]{color:#ae3726;margin-top:8px}
@media(max-height:680px){.gy-grid aside{position:static}}
@container(max-width:790px){.gy-grid{grid-template-columns:minmax(0,1fr);gap:0}.gy-grid aside{position:static}.gy-photo{min-height:165px}}
@container(max-width:455px){.gy-pair{grid-template-columns:minmax(0,1fr)}.gy-editor header span:empty{display:none}.gy-upload{padding:10px;gap:6px}.gy-upload>svg{display:none}.gy-editor :is(input:not([hidden]),select,textarea){font-size:16px}.gy-editor header span:not(:empty){width:100%;margin-left:46px}.gy-upload small{white-space:normal;overflow-wrap:anywhere}}
`}</style>
      <header>
        <button type="button" className="gy-back" onClick={back} aria-label="Go back"><ArrowLeft size={20}/></button>
        <h1>Create a trip</h1>
        <span role="status">{saveStatus}</span>
      </header>
      <div className="gy-grid">
        <form id="gy-trip" onSubmit={handleSubmit}>
          <fieldset disabled={isSubmitting}>
            <section>
              <h2><b>01</b> Where and when</h2>
              <div className="gy-pair">
                {fields.map(([name,label,placeholder]) => (
                  <label key={name} className={name === "title" ? "gy-wide" : ""}>{label}
                    <input id={"gy-"+name} name={name} required type={placeholder ? "text" : "date"}
                      min={placeholder ? undefined : name === "endDate" && d.startDate > todayStr ? d.startDate : todayStr}
                      placeholder={placeholder} value={d[name]} onChange={handleInputChange}/>
                  </label>
                ))}
              </div>
              {d.startDate && d.startDate < todayStr && <p role="alert">Choose today or a future start date.</p>}
              <div className="gy-upload">
                <Camera size={21}/><div><strong>Cover photo</strong>
                  <small>{file ? file.name : isFetchingAutoCover ? "Finding destination photos…" : "Optional · Images up to 5 MB"}</small>
                </div>
                <button type="button" onClick={() => fileInputRef.current?.click()}>{imagePreview ? "Change" : "Upload"}</button>
                {imagePreview && <button type="button" aria-label="Remove photo" onClick={removeImage}><X size={16}/></button>}
                <input type="file" hidden accept="image/*" ref={fileInputRef} onChange={handleImageChange}/>
              </div>
              {!imagePreview && autoCoverOptions.length > 0 && <div className="gy-covers">
                {autoCoverOptions.map((url,i) => <button type="button" key={i} aria-label={"Select cover "+(i+1)}
                  aria-pressed={i===selectedAutoCoverIndex} onClick={() => setSelectedAutoCoverIndex(i)}>
                  <img src={url} alt=""/></button>)}
              </div>}
            </section>
            <section>
              <h2><b>02</b> Trip plan</h2>
              <div className="gy-pair">
                <label>Category<select name="category" value={d.category} onChange={handleInputChange}>
                  {[...new Set(["Adventure", ...GROUP_CATEGORIES, d.category])].map(c => <option key={c}>{c}</option>)}
                </select></label>
                <label>Estimated budget (₹)<input type="number" min="0" step="0.01" name="budget" value={d.budget} onChange={handleInputChange} placeholder="Split costs"/></label>
                <label className="gy-wide">Itinerary <small>{d.description.length}/500</small>
                  <textarea rows={4} name="description" maxLength={500} value={d.description} onChange={handleInputChange}
                    placeholder="Where will you meet? What will you do together?"/>
                </label>
              </div>
              <strong>Interests <small>{d.tags.length}/8</small></strong>
              <div className="gy-tags">{predefinedTags.map(tag => <button key={tag} type="button" aria-pressed={d.tags.includes(tag)}
                disabled={d.tags.length>=8 && !d.tags.includes(tag)} onClick={() => handleTagToggle(tag)}>
                {d.tags.includes(tag) && <Check size={13}/>}{tag}</button>)}</div>
            </section>
            <section>
              <h2><b>03</b> Group and privacy</h2>
              <div className="gy-counter"><strong>Group size</strong>
                <button type="button" aria-label="Fewer travelers" disabled={d.maxMembers<=2} onClick={() => resizeGroup(-1)}><Minus size={16}/></button>
                <output>{d.maxMembers}</output>
                <button type="button" aria-label="More travelers" disabled={d.maxMembers>=500} onClick={() => resizeGroup(1)}><Plus size={16}/></button>
              </div>
              <div className="gy-pair">{[false,true].map(priv => <button className="gy-privacy" type="button" key={String(priv)}
                aria-pressed={d.isPrivate===priv} onClick={() => setFormData(prev => ({...prev,isPrivate:priv}))}>
                {priv ? <Lock size={17}/> : <Globe size={17}/>} {priv ? "Private" : "Public"}
                {d.isPrivate===priv && <Check size={16}/>}</button>)}</div>
            </section>
          </fieldset>
        </form>
        <aside>
          <div className="gy-card">
            <div className="gy-photo">
              <img src={cover || fallback} alt="" onError={e => { if (e.currentTarget.getAttribute("src") !== fallback) e.currentTarget.src=fallback; }}/>
              <span><Mountain size={15}/>{d.category}</span>
              <div><small>Trip preview</small><h3>{d.title.trim() || "Your next adventure"}</h3></div>
            </div>
            <div className="gy-info">
              <p><MapPin/>{d.from.trim() || "Start"} → {d.destination.trim() || "Destination"}</p>
              <p><Calendar/>{datesOK ? getDurationString() : "Choose your dates"}</p>
              <p><Users/>Up to {d.maxMembers} travelers · {d.isPrivate ? "Private" : "Public"}</p>
              <p><IndianRupee/>{Number(d.budget)>0 ? "₹"+Number(d.budget).toLocaleString("en-IN")+" estimated" : "Split costs"}</p>
            </div>
            <div className="gy-progress">
              <strong>Trip checklist <small>{count} of 4</small></strong>
              <progress value={count} max="4" aria-label="Required details completed"/>
              <div>{checks.map(([label,ok,id]) => <button type="button" key={id} onClick={() => document.getElementById("gy-"+id)?.focus()}>
                <i className={ok ? "done" : ""}>{ok && <Check size={12}/>}</i>{label}</button>)}</div>
            </div>
            {launch}
          </div>
        </aside>
      </div>
      {showVerificationModal && <VerificationRequiredModal isOpen onClose={() => setShowVerificationModal(false)}
        actionName="Host Trips" verificationStatus={user?.verificationStatus || "unverified"} rejectionReason={user?.verificationNote || ""}/>}
    </div>
  );
};

export default CreateBuddyTrip;
