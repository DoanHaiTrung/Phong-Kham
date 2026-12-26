(() => {
"use strict";
const token=localStorage.getItem("token");
const rows=document.getElementById("serviceRows"), dialog=document.getElementById("serviceDialog"), form=document.getElementById("serviceForm");
let items=[];
const field=(item,key)=>item?.[key]??item?.[key[0].toLowerCase()+key.slice(1)]??"";
async function api(path,method="GET",body){return requestApi(path,{method,body:body?JSON.stringify(body):undefined});}
function money(v){return Number(v||0).toLocaleString("vi-VN")+" đ";}
function render(){const q=document.getElementById("searchService").value.toLocaleLowerCase("vi");const list=items.filter(x=>String(field(x,"Name")).toLocaleLowerCase("vi").includes(q));rows.replaceChildren();list.forEach(x=>{const tr=document.createElement("tr");[field(x,"Id"),field(x,"Name"),field(x,"Group"),money(field(x,"Price"))].forEach(v=>{const td=document.createElement("td");td.textContent=v??"";tr.append(td);});const td=document.createElement("td"),actions=document.createElement("div");actions.className="catalog-actions";[["Xem",()=>detail(x)],["Sửa",()=>edit(x)],["Xóa",()=>remove(x)]].forEach(([label,fn])=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);actions.append(b);});td.append(actions);tr.append(td);rows.append(tr);});document.getElementById("serviceCount").textContent=`${list.length} dịch vụ`;}
async function load(){try{items=await api("/services")||[];render();}catch(e){document.getElementById("catalogMessage").textContent=e.message;}}
function open(x){form.reset();form.elements.id.value=x?field(x,"Id"):"";form.elements.name.value=x?field(x,"Name"):"";form.elements.group.value=x?field(x,"Group"):"";form.elements.price.value=x?field(x,"Price"):"";form.elements.active.checked=!x||field(x,"IsActive")!==false;document.getElementById("dialogTitle").textContent=x?"Cập nhật dịch vụ":"Thêm dịch vụ";document.getElementById("dialogMessage").textContent="";dialog.showModal();}
async function detail(x){try{const d=await api(`/services/${encodeURIComponent(field(x,"Id"))}`);const row=Array.isArray(d)?d[0]:d;const item=row||x;alert(`Mã: ${field(item,"Id")}\\nTên: ${field(item,"Name")}\\nNhóm: ${field(item,"Group")}\\nGiá: ${money(field(item,"Price"))}`);}catch(e){alert(e.message);}}
function edit(x){open(x);}
async function remove(x){if(!confirm(`Ngừng hoạt động dịch vụ "${field(x,"Name")}"?`))return;try{await api(`/services/${encodeURIComponent(field(x,"Id"))}`,"DELETE");await load();}catch(e){alert(e.message);}}
document.getElementById("addService").addEventListener("click",()=>open(null));
document.getElementById("closeDialog").addEventListener("click",()=>dialog.close());
document.getElementById("searchService").addEventListener("input",render);
form.addEventListener("submit",async e=>{e.preventDefault();const data={name:form.elements.name.value.trim(),group:form.elements.group.value.trim(),price:Number(form.elements.price.value),isActive:form.elements.active.checked};try{const id=form.elements.id.value;if(id)await api(`/services/${encodeURIComponent(id)}`,"PUT",data);else await api("/services","POST",data);dialog.close();await load();}catch(err){document.getElementById("dialogMessage").textContent=err.message;}});
if(!token)location.href="../../nguoi-dung/dungchung/index.html";else load();
})();