FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/admin/api/Admin.csproj backend/admin/api/
COPY backend/admin/BLL/BLL.csproj backend/admin/BLL/
COPY backend/admin/DAL/DAL.csproj backend/admin/DAL/
COPY backend/admin/Model/Model.csproj backend/admin/Model/
COPY backend/admin/Common/Common.csproj backend/admin/Common/
RUN dotnet restore backend/admin/api/Admin.csproj
COPY backend/admin/api/ backend/admin/api/
COPY backend/admin/ backend/admin/
RUN dotnet publish backend/admin/api/Admin.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.Admin.dll"]
