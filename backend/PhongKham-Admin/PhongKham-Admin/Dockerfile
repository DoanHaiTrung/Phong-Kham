FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/PhongKham-Admin/PhongKham-Admin/PhongKham-Admin.csproj backend/PhongKham-Admin/PhongKham-Admin/
COPY backend/Shared/Common/Common.csproj backend/Shared/Common/
COPY backend/Shared/BLL/BLL.csproj backend/Shared/BLL/
COPY backend/Shared/DAL/DAL.csproj backend/Shared/DAL/
COPY backend/Shared/Model/Model.csproj backend/Shared/Model/
RUN dotnet restore backend/PhongKham-Admin/PhongKham-Admin/PhongKham-Admin.csproj
COPY backend/PhongKham-Admin/PhongKham-Admin/ backend/PhongKham-Admin/PhongKham-Admin/
COPY backend/Shared/ backend/Shared/
RUN dotnet publish backend/PhongKham-Admin/PhongKham-Admin/PhongKham-Admin.csproj -c Release -o /app/publish --no-restore
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.QuanTri.dll"]
