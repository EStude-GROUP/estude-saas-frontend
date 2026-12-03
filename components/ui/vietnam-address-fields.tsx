"use client";

import { CustomSelect, Input } from "./form-control";
import { findVietnamProvince, vietnamProvinces } from "@/lib/vietnam-addresses";

interface AddressValue {
  provinceCity: string;
  wardCommune: string;
  specificAddress: string;
}

export function VietnamAddressFields({ value, onChange }: {
  value: AddressValue;
  onChange: (value: AddressValue) => void;
}) {
  const province = findVietnamProvince(value.provinceCity);
  const provinces = vietnamProvinces.map(({ name }) => ({ value: name, label: name }));
  if (value.provinceCity && !province) {
    provinces.unshift({ value: value.provinceCity, label: `${value.provinceCity} (đang lưu)` });
  }
  const wards = (province?.wards ?? []).map(({ name }) => ({ value: name, label: name }));
  if (value.wardCommune && !wards.some((ward) => ward.value === value.wardCommune)) {
    wards.unshift({ value: value.wardCommune, label: `${value.wardCommune} (đang lưu)` });
  }

  return <>
    <CustomSelect
      label="Tỉnh/Thành phố" buttonClassName="!rounded-lg" searchable
      value={province?.name ?? value.provinceCity}
      options={[{ value: "", label: "Chưa cập nhật" }, ...provinces]}
      placeholder="Chọn tỉnh/thành phố" searchPlaceholder="Tìm tỉnh/thành phố..."
      onValueChange={(provinceCity) => onChange({
        ...value, provinceCity,
        wardCommune: findVietnamProvince(provinceCity)?.code === province?.code && provinceCity
          ? value.wardCommune : "",
      })}
    />
    <CustomSelect
      label="Phường/Xã/Đặc khu" buttonClassName="!rounded-lg" searchable
      value={value.wardCommune} disabled={!province}
      options={[{ value: "", label: "Chưa cập nhật" }, ...wards]}
      placeholder={province ? "Chọn phường/xã/đặc khu" : "Chọn tỉnh/thành phố trước"}
      searchPlaceholder="Tìm phường/xã/đặc khu..."
      onValueChange={(wardCommune) => onChange({ ...value, wardCommune })}
    />
    {value.provinceCity && !province && <p className="text-xs text-slate-500 sm:col-span-2">
      Địa chỉ đang lưu được giữ nguyên. Chọn tỉnh/thành phố trong danh mục mới để chọn phường/xã.
    </p>}
    <Input
      label="Địa chỉ cụ thể" className="!rounded-lg" containerClassName="sm:col-span-2"
      value={value.specificAddress} maxLength={500} autoComplete="street-address"
      placeholder="Số nhà, tên đường, thôn/ấp..."
      onChange={(event) => onChange({ ...value, specificAddress: event.target.value })}
    />
  </>;
}
