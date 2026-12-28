FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/DangNhap/DangNhap.csproj backend/DangNhap/
COPY backend/Shared/BLL/BLL.csproj backend/Shared/BLL/
COPY backend/Shared/DAL/DAL.csproj backend/Shared/DAL/
COPY backend/Shared/Model/Model.csproj backend/Shared/Model/
RUN dotnet restore backend/DangNhap/DangNhap.csproj
COPY backend/DangNhap/ backend/DangNhap/
COPY backend/NguoiDung/Middleware/ backend/NguoiDung/Middleware/
COPY backend/NguoiDung/Services/ backend/NguoiDung/Services/
COPY backend/NguoiDung/Controllers/Attributes/ backend/NguoiDung/Controllers/Attributes/
COPY backend/NguoiDung/Controllers/Filters/ backend/NguoiDung/Controllers/Filters/
COPY backend/NguoiDung/Controllers/Shared/ backend/NguoiDung/Controllers/Shared/
COPY backend/Shared/ backend/Shared/
RUN dotnet publish backend/DangNhap/DangNhap.csproj -c Release -o /app/publish --no-restore
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.DangNhap.dll"]
